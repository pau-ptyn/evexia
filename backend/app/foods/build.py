"""Make data/foods/foods.json from the USDA files and our own lists.

    python -I app/foods/build.py FOLDER_WITH_UNZIPPED_USDA_CSV_FILES

usda.txt         FDC ID | USDA name | our name | other names | our portions | mixed
ingredients.txt  short name | FDC ID | USDA name
recipes.txt      name | other names | portions | mixed | cooked grams | ingredient grams, ... | note

The USDA name is written next to every ID and compared with the USDA file, so a wrong ID stops the build.
An ingredient can also be the slug of a recipe higher up in the list.
"""

import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # python -I does not add it

from app.foods.text import plain

DATA = Path(__file__).resolve().parents[2] / "data" / "foods"
VALUES = ("kcal", "protein", "carbs", "fat")
# SR Legacy uses nutrient IDs. FNDDS uses the older nutrient numbers.
NUTRIENTS = {"1008": 0, "208": 0, "1003": 1, "203": 1, "1005": 2, "205": 2, "1004": 3, "204": 3}
USELESS = re.compile(
    r"not specified|\b(cubic|surface) inch|guideline|\blb\b|refuse|\bns\b|school|yields|tap water|with sauce|"
    r"moon cake|little debbie|pepperidge|texas toast|any size", re.IGNORECASE)
ABOUT = (
    "Nutrition is per 100 g. Foods marked USDA come from FoodData Central (SR Legacy and FNDDS), public domain. "
    "Filipino dishes are our own recipes, not measured and not from a published table. Ingredients are edible "
    "parts in grams: no bone, shell or peel. A dish has the summed nutrition of its raw ingredients divided by "
    "our assumed cooked weight, because cooking mostly removes water. Cooked weight includes the sauce or broth. "
    "Fat that melts out stays in the dish, except in grilled and roasted dishes, which start from USDA cooked "
    "meat because the fat drips off. Fried dishes list only the oil we "
    "assume is absorbed. Salt and spices are left out because they add almost no calories."
)


def _rows(path: Path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f)


def _lines(path: Path):
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            yield [x.strip() for x in line.split("|")]


def read_usda(folder: Path, wanted: set[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for file in sorted(folder.rglob("food_nutrient.csv")):
        d = file.parent
        here = {r["fdc_id"]: {"name": " ".join(r["description"].split()), "values": [None] * 4, "portions": []}
                for r in _rows(d / "food.csv") if r["fdc_id"] in wanted}
        for r in _rows(file):
            if r["fdc_id"] in here and r["nutrient_id"] in NUTRIENTS:
                here[r["fdc_id"]]["values"][NUTRIENTS[r["nutrient_id"]]] = float(r["amount"])
        units = {r["id"]: r["name"] for r in _rows(d / "measure_unit.csv")}
        for r in _rows(d / "food_portion.csv"):
            if r["fdc_id"] in here:
                here[r["fdc_id"]]["portions"].append(_portion(r, units))
        found |= here
    return found


def _portion(r: dict, units: dict) -> dict | None:
    unit = units.get(r["measure_unit_id"], "")
    amount = r["amount"].removesuffix(".0")
    # In FNDDS the modifier is only a code number.
    detail = "" if r["modifier"].isdigit() else r["modifier"]
    parts = [amount, "" if unit == "undetermined" else unit, r["portion_description"], detail]
    full = " ".join(p for p in parts if p)
    label = re.sub(r"\s*\(.*?\)|, NFS", "", full).strip()
    grams = float(r["gram_weight"] or 0)
    useless = USELESS.search(label) or "(with ice)" in full
    if not grams or grams > 1500 or useless or len(label) > 40:
        return None
    return {"label": label, "grams": _tidy(grams)}


def _different(theirs: list[dict | None], known: set[str]) -> list[dict]:
    """USDA portions with a label of their own. Two bottles of different sizes would both be "1 bottle"."""
    out = {}
    for p in theirs:
        if p and p["label"] not in known:
            out.setdefault(p["label"], p)
    return list(out.values())


def _tidy(x: float) -> float | int:
    x = round(x, 1)
    return int(x) if x == int(x) else x


def _portions(text: str) -> list[dict]:
    pairs = [p.rsplit("=", 1) for p in text.split(";") if p.strip()]
    return [{"label": a.strip(), "grams": _tidy(float(b))} for a, b in pairs]


def _aliases(text: str) -> list[str]:
    return [a.strip() for a in text.split(",") if a.strip()]


def slug(name: str) -> str:
    return plain(name).replace(" ", "-")


def build(folder: Path, lists: Path = DATA) -> dict:
    foods = list(_lines(lists / "usda.txt"))
    items = list(_lines(lists / "ingredients.txt"))
    usda = read_usda(folder, {r[0] for r in foods} | {r[1] for r in items})

    def check(fdc_id: str, name: str) -> dict:
        got = usda.get(fdc_id)
        if not got:
            raise SystemExit(f"FDC ID {fdc_id} ({name}) is not in the USDA files")
        if got["name"] != " ".join(name.split()):
            raise SystemExit(f"FDC ID {fdc_id} is {got['name']!r}, but the list says {name!r}")
        if None in got["values"]:
            raise SystemExit(f"FDC ID {fdc_id} ({name}) has missing values")
        return got

    out = []
    for fdc_id, usda_name, name, aliases, portions, mixed in foods:
        got = check(fdc_id, usda_name)
        ours = _portions(portions)
        theirs = _different(got["portions"], {p["label"] for p in ours})
        out.append({
            "slug": slug(name), "name": name, "source": "usda", "source_id": fdc_id, "source_label": "USDA",
            "usda_name": usda_name, **dict(zip(VALUES, got["values"], strict=True)), "mixed": mixed == "mixed",
            "aliases": _aliases(aliases),
            "portions": (ours + theirs)[:max(4, len(ours))] or [{"label": "100 g", "grams": 100}],
        })

    pantry = {}
    for short, fdc_id, *usda_name in items:
        if fdc_id == "0":  # water
            pantry[short] = {"name": short, "usda_id": None, **dict.fromkeys(VALUES, 0.0)}
        else:
            got = check(fdc_id, usda_name[0])
            pantry[short] = {"name": usda_name[0], "usda_id": fdc_id,
                             **dict(zip(VALUES, got["values"], strict=True))}

    for name, aliases, portions, mixed, cooked, parts, note in _lines(lists / "recipes.txt"):
        ingredients = []
        for part in parts.split(","):
            short, grams = part.strip().rsplit(" ", 1)
            if short not in pantry:
                raise SystemExit(f"{name}: unknown ingredient {short!r}")
            ingredients.append({"grams": _tidy(float(grams)), **pantry[short]})
        cooked = float(cooked)
        values = {v: round(sum(i["grams"] * i[v] for i in ingredients) / cooked, 2) for v in VALUES}
        s = slug(name)
        out.append({
            "slug": s, "name": name, "source": "recipe", "source_id": s, "source_label": "Our recipe, estimated",
            **values, "mixed": mixed == "mixed", "aliases": _aliases(aliases),
            "portions": _portions(portions),
            "recipe": {"cooked_grams": _tidy(cooked), "note": note, "ingredients": ingredients},
        })
        pantry[s] = {"name": name, "usda_id": None, **values}

    notes = lists / "kcal_notes.txt"
    reasons = dict(_lines(notes)) if notes.exists() else {}
    for f in out:
        if f["slug"] in reasons:
            f["kcal_note"] = reasons[f["slug"]]
    return {"about": ABOUT, "foods": out}


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    data = build(Path(sys.argv[1]))
    # One food per line keeps changes easy to read.
    lines = ",\n".join(json.dumps(f, ensure_ascii=False) for f in data["foods"])
    text = f'{{"about": {json.dumps(data["about"])},\n"foods": [\n{lines}\n]}}\n'
    (DATA / "foods.json").write_text(text, encoding="utf-8", newline="\n")
    recipes = sum(f["source"] == "recipe" for f in data["foods"])
    print(f"{len(data['foods']) - recipes} USDA foods and {recipes} recipes")


if __name__ == "__main__":
    main()
