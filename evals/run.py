"""Accuracy tests. See README.md.

    python evals/run.py --set text|n5k|filipino --part tuning|final [--live]

Without --live it scores saved answers and uses no network.
"""
import argparse
import base64
import hashlib
import json
import logging
import struct
import sys
import time
from collections.abc import Callable
from dataclasses import asdict
from pathlib import Path
from statistics import mean

import httpx

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "backend")]

import score
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import clock
from app import db as appdb
from app.ai import photo, reader
from app.config import settings
from app.foods import embed
from app.foods.text import key
from app.meals import service as meals
from app.models import Food

DATA, ANSWERS, PHOTOS = HERE / "data", HERE / "answers", HERE / "photos"
VECTORS, REQUESTS = ANSWERS / "vectors.json", ANSWERS / "requests.json"
DAY_LIMIT = 170  # the app needs the rest of Google's free 500 a day
PAUSE = 6.5  # seconds, so under 10 requests a minute
BASELINE = "Estimate the total calories (kcal) and total protein (grams) of all the food in this photo."
_half = f"<{embed.EMBEDDING_SIZE}e"


class Stop(Exception):
    """End the live run. Everything answered so far is saved."""


# Files


def load(path: Path, empty):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else empty


def save(path: Path, data: dict) -> None:
    """One entry per line, so changes are easy to read."""
    def lines(d: dict) -> str:
        return "{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in d.items()) + "\n}"
    body = ",\n".join(f"{json.dumps(k)}: {lines(v) if isinstance(v, dict) else json.dumps(v)}" for k, v in data.items())
    path.parent.mkdir(exist_ok=True)
    part = path.with_suffix(".part")
    part.write_text("{\n" + body + "\n}\n", encoding="utf-8", newline="\n")
    part.replace(path)


def prompt_id() -> str:
    """Changes when the app's prompt or answer format changes, so old answers are not mixed with new ones."""
    return hashlib.sha256((reader.RULES + json.dumps(reader.SCHEMA)).encode()).hexdigest()[:8]


# Asking Google


class Counted(httpx.HTTPTransport):
    """Counts every request, retries included, keeps them apart and stops at our own daily limit."""

    last = 0.0

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        day, used = str(clock.today()), load(REQUESTS, {})
        if used.get(day, 0) >= DAY_LIMIT:
            raise Stop(f"our own limit of {DAY_LIMIT} requests a day is reached")
        time.sleep(max(0.0, Counted.last + PAUSE - time.monotonic()))
        Counted.last = time.monotonic()
        save(REQUESTS, used | {day: used.get(day, 0) + 1})
        return super().handle_request(request)

    def close(self) -> None:
        """The reader opens and closes a client for each question; this object stays usable."""

    def __enter__(self):
        return self

    def __exit__(self, *_) -> None:
        pass


def ask_baseline(jpeg: bytes, transport: httpx.BaseTransport) -> dict:
    """What the app would show if it simply trusted the model."""
    s, number = settings(), {"type": "NUMBER"}
    body = {
        "contents": [{"role": "user", "parts": [
            {"inlineData": {"mimeType": "image/jpeg", "data": base64.b64encode(jpeg).decode()}}, {"text": BASELINE}]}],
        "generationConfig": {"responseMimeType": "application/json", "responseSchema": {
            "type": "OBJECT", "properties": {"kcal": number, "protein": number}, "required": ["kcal", "protein"]}},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent"
    with httpx.Client(transport=transport, timeout=30) as http:
        r = http.post(url, json=body, headers={"x-goog-api-key": s.gemini_api_key})
    if r.status_code == 429:
        raise reader.ReaderLimit
    try:
        r.raise_for_status()
        got = json.loads(r.json()["candidates"][0]["content"]["parts"][-1]["text"])
        return {k: float(got[k]) for k in ("kcal", "protein")}
    except (httpx.HTTPStatusError, ValueError, KeyError, IndexError, TypeError):
        raise reader.ReaderBusy(used=True) from None


def ask_all(name: str, items: list[dict], answers: dict, path: Path) -> None:
    """Fill in the missing answers, saving after each one."""
    transport = Counted()
    google = reader.GeminiReader(settings().gemini_api_key, settings().gemini_model, transport)

    def jpeg(item: dict) -> bytes:
        file = PHOTOS / name / item.get("file", f"{item['id']}.png")
        if not file.exists():
            raise Stop("photos are missing: run python evals/download.py")
        return photo.clean(file.read_bytes())

    questions: dict[str, Callable] = {"meals": lambda i: [
        asdict(f) for f in (google.read_text(i["text"]) if name == "text" else google.read_photo(jpeg(i), None))]}
    if name == "n5k":
        questions["baseline"] = lambda i: ask_baseline(jpeg(i), transport)
    failed = 0
    for kind, ask in questions.items():
        for item in items:
            if item["id"] in answers[kind]:
                continue
            try:
                answers[kind][item["id"]] = ask(item)
            except reader.ReaderLimit:
                raise Stop("Google's limit is reached") from None
            except (reader.ReaderBusy, httpx.HTTPError):
                failed += 1
                print(f"  no answer for {item['id']}")
                if failed >= 5:
                    raise Stop("Google is too busy") from None
                continue
            save(path, answers)


class Vectors:
    """Saved embeddings of the names the AI gave, used in place of a call to Google."""

    def __init__(self):
        self.saved: dict[str, str] = load(VECTORS, {"names": {}})["names"]
        self.missing: set[str] = set()

    def __call__(self, name: str) -> list[float] | None:
        if name in self.saved:
            return list(struct.unpack(_half, base64.b64decode(self.saved[name])))
        self.missing.add(name)
        return None

    def fetch(self) -> None:
        names, transport = sorted(self.missing), Counted()
        old, embed.client = embed.client, lambda timeout: httpx.Client(transport=transport, timeout=timeout)
        try:
            for i in range(0, len(names), embed.BATCH):
                batch = names[i:i + embed.BATCH]
                got = embed._ask([f"task: search result | query: {n}" for n in batch], timeout=60)
                self.saved |= {n: base64.b64encode(struct.pack(_half, *v)).decode()
                               for n, v in zip(batch, got, strict=True)}
                save(VECTORS, {"names": dict(sorted(self.saved.items()))})
        except (embed.Limited, httpx.HTTPError, ValueError, KeyError) as e:
            raise Stop(f"embeddings: {type(e).__name__}") from None
        finally:
            embed.client = old
        self.missing.clear()


# From answers to scores


def truths(item: dict) -> list[score.Truth]:
    return [score.Truth(frozenset(key(n) for n in [f["name"], *f.get("names", [])]), frozenset(f["slugs"]),
                        f.get("grams"), f.get("typed", False), f.get("optional", False)) for f in item["foods"]]


def read(db: Session, answer: list[dict], typed: str | None) -> list[tuple[score.Read, dict]]:
    """The app's own code decides the food, the range and the mark."""
    slugs, out = dict(db.execute(select(Food.id, Food.slug)).all()), []
    lines = meals.read_items(db, [reader.ReadFood(**f) for f in answer], typed)
    for f, (line, _) in zip(answer, lines, strict=True):
        n = line["item"]
        out.append((score.Read(
            key(f["name"]), slugs[n["food"]["id"]] if n else None, line["check"],
            (line["grams_low"], line["grams_likely"], line["grams_high"]),
            tuple(slugs[c["id"]] for c in line["choices"]), line["check_reason"]), line))
    return out


def total(lines: list[tuple[score.Read, dict]], what: str) -> score.Range:
    """The whole meal as first shown. A line without a food adds nothing, as in the app."""
    if what == "grams":
        return tuple(sum(r.grams[i] for r, _ in lines) for i in range(3))
    low = high = likely = 0.0
    for r, line in lines:
        if n := line["item"]:
            low, high = low + n[what][0], high + n[what][1]
            # The app shows a range only. Its middle is the food's own value for the likely grams.
            food = n["food"]["kcal_100g"] if what == "kcal" else line["protein_100g"]
            likely += r.grams[1] / 100 * food
    return low, likely, high


def evaluate(db: Session, name: str, items: list[dict], answers: dict) -> dict:
    per_food = {f.slug: f for f in db.scalars(select(Food))}
    out = {"meals": [], "pairs": [], "totals": {"grams": [], "kcal": [], "protein": []},
           "typed": [], "household": [], "baseline": {"kcal": {}, "protein": {}}}
    for item in items:
        if item["id"] not in answers["meals"]:
            continue
        lines = read(db, answers["meals"][item["id"]], item["text"] if name == "text" else None)
        for r, line in lines:
            line["protein_100g"] = per_food[r.slug].protein if r.slug else 0
        out["meals"].append((item, lines))
        if name == "n5k":
            true = {k: item[k] for k in out["totals"]}
            for k, rows in out["baseline"].items():
                if item["id"] in answers["baseline"]:
                    rows[item["id"]] = (true[k], answers["baseline"][item["id"]][k])
        else:
            real = truths(item)
            pairs = score.pair([r for r, _ in lines], real)
            out["pairs"].append(pairs)
            for p in pairs:
                if p.read and p.truth and p.truth.grams:
                    out["typed" if p.truth.typed else "household"].append((p.truth.grams, p.read.grams))
            # Calories of a typed meal come from our own table, so this only tests reading and matching.
            if not item["foods"] or not all(f["slugs"] and f.get("grams") for f in item["foods"]):
                continue
            first = [(f["grams"], per_food[f["slugs"][0]]) for f in item["foods"]]
            true = {"grams": sum(g for g, _ in first), "kcal": sum(g / 100 * f.kcal for g, f in first),
                    "protein": sum(g / 100 * f.protein for g, f in first)}
        for k, rows in out["totals"].items():
            rows.append((true[k], total(lines, k)))
    return out


# Showing


def share(part_whole: tuple[int, int]) -> str:
    part, whole = part_whole
    if not whole:
        return "none"
    low, high = score.wilson(part, whole)
    return f"{part} of {whole} ({part / whole:.0%}, 95% CI {low:.0%} to {high:.0%})"


def error_row(label: str, unit: str, rows: list) -> str:
    e = score.error(rows)
    if e is None:
        return f"| {label} | 0 | | | | | |"
    low, high = e.percent_ci
    inside = share(e.inside) if e.inside else "no range"
    width = f"{e.width:.0%}" if e.width is not None else ""
    return (f"| {label} | {e.n} | {e.average:.0f} {unit} | {e.percent:.0%} ({low:.0%} to {high:.0%}) | {e.bias:+.0%} "
            f"| {inside} | {width} |")


def versus(what: str, result: dict) -> str:
    """The same meals, ours against the baseline, so an easy or hard meal counts the same for both."""
    ours = {item["id"]: row for (item, _), row in zip(result["meals"], result["totals"][what], strict=True)}
    more = [abs(ours[i][1][1] - true) - abs(guess - true) for i, (true, guess) in result["baseline"][what].items()]
    if not more:
        return f"{what}: no baseline answers"
    low, high = score.bootstrap(more, mean)
    return (f"{what}: our error minus the baseline's is {mean(more):+.1f} per meal (95% CI {low:+.1f} to {high:+.1f}); "
            f"we were closer in {sum(m < 0 for m in more)} of {len(more)}")


def report(name: str, asked: int, result: dict) -> list[str]:
    out = [f"Answered: {len(result['meals'])} of {asked} entries", ""]
    lines = [r for _, ls in result["meals"] for r, _ in ls]
    if name == "n5k":
        out += [f"Lines marked \"please check\": {share((sum(r.marked for r in lines), len(lines)))}",
                f"Lines with no food suggested: {share((sum(r.slug is None for r in lines), len(lines)))}", ""]
    else:
        f = score.foods(result["pairs"])
        mains = [(next((p.read for p in pairs if p.truth == truths(item)[0]), None), truths(item)[0])
                 for (item, _), pairs in zip(result["meals"], result["pairs"], strict=True) if item["foods"]]
        in_table = [(r, t) for r, t in mains if t.slugs]
        everything = [{c for x, _ in ls for c in (x.slug, *x.choices)} for item, ls in result["meals"]
                      if item["foods"] and item["foods"][0]["slugs"]]
        out += ["| Measure | Result |", "|---|---|",
                f"| Main food read | {share((sum(r is not None for r, _ in mains), len(mains)))} |",
                f"| Main food not in our table | {share((len(mains) - len(in_table), len(mains)))} |",
                (f"| Main food suggested right, when in our table | "
                f"{share((sum(bool(r) and r.slug in t.slugs for r, t in in_table), len(in_table)))} |"),
                ("| Main food suggested or in the choices, when in our table | "
                f"{share((sum(bool(c & t.slugs) for c, (_, t) in zip(everything, in_table, strict=True)), len(in_table)))} |"),
                f"| Foods found | {share(f.found)} |", f"| Extra foods | {share(f.extra)} |",
                f"| Right food suggested | {share(f.right)} |", f"| Marked \"please check\" | {share(f.marked)} |",
                f"| Marks that were deserved | {share(f.deserved)} |",
                f"| **Wrong and not marked** | {share(f.wrong_not_marked)} |"]
        out += [f"| Marked: {why} | {n}, deserved {bad} |" for why, (bad, n) in sorted(f.reasons.items())] + [""]
    if name != "filipino":
        out += [("| Amount | n | Average error | Error as % (95% CI) | Too high or low | True value inside our range "
                "| Typical range width |"), "|---|---|---|---|---|---|---|"]
        out += [error_row(f"{k} per meal", "kcal" if k == "kcal" else "g", v) for k, v in result["totals"].items()]
        if name == "text":
            out += [error_row("grams per food, typed", "g", result["typed"]),
                    error_row("grams per food, household measure", "g", result["household"])]
        else:
            out += [error_row(f"baseline {k} per meal", "kcal" if k == "kcal" else "g", list(v.values()))
                    for k, v in result["baseline"].items()]
            out += [""] + [versus(k, result) for k in result["baseline"]]
    return out


def show(name: str, result: dict) -> None:
    for n, (item, lines) in enumerate(result["meals"]):
        print(f"\n{item['id']} {item.get('text') or item.get('title') or ', '.join(item['main'])}")
        if name == "n5k":
            for k, rows in result["totals"].items():
                t, (low, likely, high) = rows[n]
                print(f"   {k}: true {t:.0f}, we say {likely:.0f} ({low:.0f}-{high:.0f})")
        else:
            missed = [", ".join(p.truth.names) for p in result["pairs"][n] if p.read is None]
            print("   missed:", "; ".join(missed) or "none")
        right = {id(p.read) for p in (result["pairs"][n] if result["pairs"] else []) if p.right}
        for r, line in lines:
            state = "" if name == "n5k" else "right" if id(r) in right else "WRONG"
            print(f"   {state:5} {line['read_name']} -> {r.slug} {r.grams[1]:.0f} g", f"[{r.reason}]" if r.marked else "")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--set", required=True, choices=("text", "n5k", "filipino"))
    p.add_argument("--part", required=True, choices=("tuning", "final"))
    p.add_argument("--live", action="store_true", help="ask Google for the missing answers first")
    p.add_argument("--owner-approved", action="store_true", help="needed for a live run of the final part")
    p.add_argument("--widen", type=float, help="try another grams_widen")
    p.add_argument("--show", action="store_true", help="print every entry")
    a = p.parse_args()
    logging.getLogger("httpx").setLevel(logging.WARNING)
    if a.live and a.part == "final" and not a.owner_approved:
        p.error("the final part is run once, after the owner approves it (--owner-approved)")
    if a.widen is not None:
        settings().grams_widen = a.widen

    items = [i for i in load(DATA / f"{a.set}.json", []) if i["part"] == a.part]
    path = ANSWERS / f"{a.set}-{a.part}.json"
    fresh = {"model": settings().gemini_model, "prompt": prompt_id(), "date": str(clock.today()), "meals": {}}
    answers = load(path, fresh | ({"baseline": {}} if a.set == "n5k" else {}))
    same = (answers["model"], answers["prompt"]) == (fresh["model"], fresh["prompt"])
    if a.live and not same:
        p.error(f"{path.name} was made with another model or prompt. Move it away to start again.")
    stopped = None
    vectors = embed.embed_query = Vectors()
    with appdb.session() as db:
        db.execute(text("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY"))
        db.commit()
        if a.live:
            try:
                ask_all(a.set, items, answers, path)
                evaluate(db, a.set, items, answers)  # finds the names that need an embedding
                vectors.fetch()
            except Stop as e:
                stopped = e
        result = evaluate(db, a.set, items, answers)
        foods, embedded = db.execute(text("SELECT count(*), count(embedding) FROM foods")).one()
    if a.show:
        show(a.set, result)
    print(f"\n{a.set}, {a.part} part. {answers['model']}, asked {answers['date']}, prompt {answers['prompt']}, "
          f"grams_widen {settings().grams_widen}, {foods} foods ({embedded} with embeddings)")
    if not same:
        print("Note: these answers were made with another model or prompt than the app uses now.")
    if vectors.missing:
        print(f"Note: {len(vectors.missing)} names have no saved embedding, so they were matched by text only.")
    print("\n".join(report(a.set, len(items), result)))
    if stopped:
        raise SystemExit(f"\nStopped early: {stopped}. Run the same command later to continue.")


if __name__ == "__main__":
    main()
