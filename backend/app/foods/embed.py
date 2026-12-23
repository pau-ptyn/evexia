"""Embeddings from Google. Only food names are sent, never anything about the user.

    python -m app.foods.embed

makes data/foods/embeddings.json. It saves after every batch, stops at a rate limit and continues when run
again. Everything still works without the file or the key.
"""

import base64
import json
import logging
import os
import struct
import time
from pathlib import Path

import httpx

from app.config import settings
from app.models import EMBEDDING_SIZE

FILE = Path(__file__).resolve().parents[2] / "data" / "foods" / "embeddings.json"
BATCH = 20
PAUSE = 15  # seconds between batches
log = logging.getLogger(__name__)
_format = f"<{EMBEDDING_SIZE}e"  # half precision is plenty for ranking and keeps the file small


class Limited(Exception):
    """Google asked us to slow down."""


def client(timeout: float) -> httpx.Client:
    return httpx.Client(timeout=timeout)


def _ask(texts: list[str], timeout: float) -> list[list[float]]:
    model = f"models/{settings().embedding_model}"
    body = {"requests": [{"model": model, "content": {"parts": [{"text": t}]},
                          "outputDimensionality": EMBEDDING_SIZE} for t in texts]}
    with client(timeout) as c:
        r = c.post(f"https://generativelanguage.googleapis.com/v1beta/{model}:batchEmbedContents", json=body,
                   headers={"x-goog-api-key": settings().gemini_api_key})
    if r.status_code == 429:
        raise Limited
    r.raise_for_status()
    vectors = [e["values"] for e in r.json()["embeddings"]]
    if len(vectors) != len(texts) or any(len(v) != EMBEDDING_SIZE for v in vectors):
        raise ValueError("unexpected answer")
    return vectors


def embed_query(text: str) -> list[float] | None:
    """None when there is no key or anything goes wrong: text search is enough then."""
    if not settings().gemini_api_key:
        return None
    try:
        return _ask([f"task: search result | query: {text}"], timeout=4)[0]
    except (httpx.HTTPError, Limited, ValueError, KeyError) as e:
        log.warning("query embedding failed: %s", type(e).__name__)
        return None


def food_text(food: dict) -> str:
    return f"title: {food['name']} | text: {', '.join([food['name'], *food['aliases']])}"


def load(path: Path = FILE) -> dict[str, tuple[str, list[float]]]:
    """slug -> (the text that was embedded, vector)"""
    if not path.exists():
        return {}
    saved = json.loads(path.read_text(encoding="utf-8"))
    if saved["model"] != settings().embedding_model:
        return {}
    return {slug: (text, list(struct.unpack(_format, base64.b64decode(v))))
            for slug, (text, v) in saved["foods"].items()}


def _save(done: dict, path: Path) -> None:
    lines = ",\n".join(
        f"{json.dumps(slug)}: {json.dumps([text, base64.b64encode(struct.pack(_format, *v)).decode()])}"
        for slug, (text, v) in sorted(done.items()))
    text = f'{{"model": {json.dumps(settings().embedding_model)}, "foods": {{\n{lines}\n}}}}\n'
    part = path.with_suffix(".part")
    part.write_text(text, encoding="utf-8", newline="\n")
    os.replace(part, path)


def run(foods: list[dict], path: Path = FILE) -> tuple[int, int]:
    """Embed what is missing or changed. Returns (done, wanted)."""
    old = load(path)
    done = {f["slug"]: old[f["slug"]] for f in foods
            if f["slug"] in old and old[f["slug"]][0] == food_text(f)}
    todo = [f for f in foods if f["slug"] not in done]
    for i in range(0, len(todo), BATCH):
        if i:
            time.sleep(PAUSE)
        batch = todo[i:i + BATCH]
        try:
            vectors = _ask([food_text(f) for f in batch], timeout=60)
        except (httpx.HTTPError, Limited, ValueError, KeyError) as e:
            print(f"Stopped: {'rate limit' if isinstance(e, Limited) else type(e).__name__}. Run again later.")
            break
        done |= {f["slug"]: (food_text(f), v) for f, v in zip(batch, vectors, strict=True)}
        _save(done, path)
    return len(done), len(foods)


def main() -> None:
    from app.foods.seed import read_foods

    if not settings().gemini_api_key:
        raise SystemExit("There is no Gemini key in the settings.")
    done, wanted = run(read_foods())
    print(f"{done} of {wanted} foods have an embedding")


if __name__ == "__main__":
    main()
