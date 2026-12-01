# scan-ocr/ — raw OCR of the SBE vol. 8 scan (FIX PASS 2.5, Task 1 acquisition)

## What this is

Page-by-page OCR text of the Bhagavadgîtâ **translation** (Telang 1882) from the
Wikimedia Commons scan used by en.wikisource:

- File: `Sacred Books of the East - Volume VIII.djvu`
  (commons.wikimedia.org/wiki/File:Sacred_Books_of_the_East_-_Volume_VIII.djvu,
  MD5 path `0/07`, public domain — published 1882, Oxford: Clarendon Press)
- Scan pages 43–137 = the complete Bhagavadgîtâ Translation section
  (verified: p137 ends with chapter XVIII verse 78 + colophon; the
  Sanatsugâtîya section starts on a later scan page and is NOT included).
- Acquired 2026-11-30 via the WikimediaOCR service (ocr.wmcloud.org,
  engine=google, 500px page thumbs). The service fetches the images itself,
  which worked from this sandbox where direct Wikimedia fetches were
  rate-limited. Fetcher: `fetch-ocr.py` (resumable).

## Page geometry (derived, used by the reconstruction)

- Printed page number = scan page − 6 (p44 → printed 38 … p137 → printed 131).
- Recto (odd printed) page tops carry a running head `CHAPTER <c>, <v>.` where
  `<v>` is the verse **current at the top of that page** (may start mid-verse);
  verso pages carry the title head `BHAGAVADGÎTÂ.`. OCR garbles roman numerals
  (`CHAPTER 1, 44.` = ch1 v44; `CHAPTER II, II.` = ch2 v11; `CHAPTER II, 55-`
  = ch2 v55; `IO2`/`IIO` = page numbers 102/110).
- The printed edition has **NO inline verse numbers**: each shloka's translation
  is an indented paragraph; OCR flattens paragraphs into consecutive lines, so
  verse boundaries must be reconstructed (see scripts/reconstruct-pd-verse-text.py
  and scripts/build-pd-reference.ts format C).
- Footnote blocks sit at page bottoms in smaller print (longer lines); they are
  separated from the verse prose during reconstruction and never enter verses.

## License / usage

- Source text: K. T. Telang, tr., *The Bhagavadgîtâ*, Sacred Books of the East
  vol. 8, 1882 — public domain.
- `license_status: "pd"`, `shipped: false` — generator input and reviewer aid
  ONLY; never shipped as a verse field. The restricted translations in
  content-source root remain forbidden as generator input; this PD reference is
  the only extra input (cleanroom-test proves it).
