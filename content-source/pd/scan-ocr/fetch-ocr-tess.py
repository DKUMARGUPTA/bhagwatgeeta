#!/usr/bin/env python3
"""
Second-pass OCR fetch with the tesseract engine for block structure.

Tesseract (unlike the google engine) emits blank lines at layout block
boundaries, which gives us the real paragraph breaks of the printed book
(each shloka's translation is one paragraph) and separates footnote blocks.
Saves one file per page under pages-tess/.

Run:  python3 content-source/pd/scan-ocr/fetch-ocr-tess.py 43 137
"""
import os
import re
import sys
import time
import html as H
import urllib.parse
import urllib.request

NAME = "Sacred_Books_of_the_East_-_Volume_VIII.djvu"
THUMB_BASE = f"https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/{NAME}"
OCR = "https://ocr.wmcloud.org/"
HERE = os.path.dirname(os.path.abspath(__file__))
PAGES_DIR = os.path.join(HERE, "pages-tess")
UA = {"User-Agent": "GitaSarathi-research/1.0 (offline PD reference builder; one-off)"}


def out_path(n: int) -> str:
    return os.path.join(PAGES_DIR, f"p{n}.txt")


def ocr_page(n: int) -> str:
    img = f"{THUMB_BASE}/page{n}-500px-{NAME}.jpg"
    params = {"image": img, "engine": "tesseract", "psm": "3"}
    url = OCR + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers=UA)
            body = urllib.request.urlopen(req, timeout=240).read().decode("utf-8", "replace")
            m = re.search(r"<textarea[^>]*>(.*?)</textarea>", body, re.S)
            if not m:
                raise RuntimeError("no textarea in response")
            return H.unescape(m.group(1))
        except Exception as e:
            wait = 30 * (attempt + 1)
            print(f"p{n} attempt {attempt + 1} failed: {e}; retry in {wait}s", file=sys.stderr)
            time.sleep(wait)
    return ""


def main() -> None:
    lo, hi = int(sys.argv[1]), int(sys.argv[2])
    os.makedirs(PAGES_DIR, exist_ok=True)
    for n in range(lo, hi + 1):
        p = out_path(n)
        if os.path.exists(p) and os.path.getsize(p) > 40:
            print(f"p{n}: cached", file=sys.stderr)
            continue
        t = ocr_page(n)
        with open(p, "w", encoding="utf-8") as f:
            f.write(t)
        print(f"p{n}: {len(t.strip())} chars, {t.count(chr(10) + chr(10))} blank lines", file=sys.stderr)
        time.sleep(12)


if __name__ == "__main__":
    main()
