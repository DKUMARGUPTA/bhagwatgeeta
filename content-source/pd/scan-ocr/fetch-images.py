#!/usr/bin/env python3
"""
Download page images of the SBE vol.8 scan for layout analysis (FIX PASS 2.5,
Task 1). Fetches the 500px page thumbs of
"Sacred Books of the East - Volume VIII.djvu" from thumb.wikimedia.org, one
file per page under images/. Paced + resumable.

Run:  python3 content-source/pd/scan-ocr/fetch-images.py 43 137
"""
import os
import sys
import time
import urllib.request

NAME = "Sacred_Books_of_the_East_-_Volume_VIII.djvu"
BASE = f"https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/{NAME}"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "images")
UA = {"User-Agent": "GitaSarathi-research/1.0 (offline PD reference builder; one-off, paced)"}


def fetch(n: int) -> bytes:
    url = f"{BASE}/page{n}-500px-{NAME}.jpg"
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers=UA)
            return urllib.request.urlopen(req, timeout=60).read()
        except Exception as e:
            wait = 45 * (attempt + 1)
            print(f"p{n} attempt {attempt + 1} failed: {e}; retry in {wait}s", file=sys.stderr)
            time.sleep(wait)
    return b""


def main() -> None:
    lo, hi = int(sys.argv[1]), int(sys.argv[2])
    os.makedirs(OUT_DIR, exist_ok=True)
    for n in range(lo, hi + 1):
        p = os.path.join(OUT_DIR, f"p{n}.jpg")
        if os.path.exists(p) and os.path.getsize(p) > 5000:
            print(f"p{n}: cached", file=sys.stderr)
            continue
        data = fetch(n)
        if not data:
            print(f"p{n}: FAILED", file=sys.stderr)
            continue
        with open(p, "wb") as f:
            f.write(data)
        print(f"p{n}: {len(data)} bytes", file=sys.stderr)
        time.sleep(10)


if __name__ == "__main__":
    main()
