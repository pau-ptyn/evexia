"""Fetch the photos listed in data/ into photos/, which Git ignores. Safe to run again: only missing ones are fetched.

    python evals/download.py [n5k|filipino]
"""
import json
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx

HERE = Path(__file__).resolve().parent
N5K = "https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/imagery/realsense_overhead/{id}/rgb.png"
HOSTS = {"storage.googleapis.com", "thumb.wikimedia.org", "upload.wikimedia.org"}
MAX_BYTES = 8 * 1024 * 1024
PAUSE = {"n5k": 0.5, "filipino": 5}  # Wikimedia asks scripts to go slowly


def main() -> None:
    http = httpx.Client(headers={"User-Agent": "food-photo-eval/0.1 (generic script)"}, timeout=40)
    for name in sys.argv[1:] or ("n5k", "filipino"):
        folder = HERE / "photos" / name
        folder.mkdir(parents=True, exist_ok=True)
        items = json.loads((HERE / "data" / f"{name}.json").read_text(encoding="utf-8"))
        for item in items:
            file = folder / item.get("file", f"{item['id']}.png")
            if file.exists():
                continue
            url = item.get("photo") or N5K.format(id=item["id"])
            if urlparse(url).scheme != "https" or urlparse(url).hostname not in HOSTS:
                raise SystemExit(f"{item['id']}: not an allowed address")
            r = http.get(url)
            if r.status_code in (403, 429, 503):
                raise SystemExit(f"The server asked us to stop ({r.status_code}). Run this again later.")
            if r.status_code != 200 or not r.content.startswith((b"\xff\xd8", b"\x89PNG")) or len(r.content) > MAX_BYTES:
                print(f"{item['id']}: no usable photo ({r.status_code})")
            else:
                file.write_bytes(r.content)
            time.sleep(PAUSE[name])
        print(f"{name}: {sum((folder / i.get('file', i['id'] + '.png')).exists() for i in items)} of {len(items)} photos")


if __name__ == "__main__":
    main()
