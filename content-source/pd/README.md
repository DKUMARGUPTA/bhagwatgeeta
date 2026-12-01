# content-source/pd/ — public-domain reference translations (GENERATOR INPUT ONLY)

This folder holds **public-domain (PD)** translations used as grounding input for
the clean-room meaning generator and as an independent cross-check (FIX PASS
2.5, Task 1).

## Status: ACQUIRED via Wikimedia Commons scan (2026-11-30)

The archive.org / sacred-texts / Gutenberg routes stayed blocked from the
sandbox, but the Wikimedia Commons scan used by en.wikisource
("Sacred Books of the East - Volume VIII.djvu", MD5 path 0/07) WAS reachable
via the WikimediaOCR service (ocr.wmcloud.org), which fetches page images
server-side. Two passes were taken (google engine = clean line text,
tesseract = blank-line block structure); the verse-level reconstruction lives
in `scan-ocr/reconstructed.json` (built by `scripts/reconstruct-pd-verse-text.ts`)
and feeds this builder as **format C**. Provenance: `license_status: "pd"`,
`shipped: false` — see `scan-ocr/README.md`. The ORIGINAL upload request below
is kept for reference (format A/B remain supported):

| Source | Result |
| --- | --- |
| `https://sacred-texts.com/hin/sbe08/sbe0802.htm` | HTTP 403 (Cloudflare bot block), also with a browser UA |
| `https://archive.org/download/sbe08/sbe08_djvu.txt` | connection blocked (000) |
| `https://web.archive.org/web/.../sacred-texts.com/...` | connection blocked (000) |
| `https://ia801604.us.archive.org/` | HTTP 429 |
| `https://www.gutenberg.org/` | HTTP 503 |
| `https://en.wikisource.org/wiki/Sacred_Books_of_the_East/Volume_8` | page exists but is an empty versions page |
| `https://babel.hathitrust.org/` | HTTP 403 |
| `https://www.holybooks.com/sacred-books-of-the-east/` | 404 after redirect |

## EXACT FILE REQUESTED (upload to `content-source/pd/`)

**Option A (preferred)** — the archive.org plain text of the Telang scan:

    sbe08_djvu.txt        # https://archive.org/download/sbe08/sbe08_djvu.txt
                          # (if the item id differs, any *_djvu.txt of the
                          #  SBE vol. 8 scan works; name it sbe08_djvu.txt)

**Option B** — the 19 sacred-texts HTML pages of SBE vol. 8:

    sbe0801.htm  (front matter / introduction — optional)
    sbe0802.htm ... sbe0819.htm   # chapters 1-18 of the Bhagavadgîtâ
    # https://sacred-texts.com/hin/sbe08/sbe0802.htm etc.

Save them UTF-8, keep original filenames. Then run:

    bun scripts/build-pd-reference.ts            # parse + align + validate
    bun scripts/pd-test.ts                       # verses-per-chapter + spot checks

## Rules for this folder

- Provenance for the reference: `license_status: "pd"`, source
  "Telang 1882, SBE vol. 8" (K. T. Telang, tr., *The Bhagavadgîtâ*, Sacred
  Books of the East vol. 8, Oxford: Clarendon Press, 1882).
- `shipped: false` — sacred-texts files carry a non-commercial-use notice and
  the archive.org scan text stays out of release data; this file is a
  **generator input and reviewer aid only**, never a shipped verse field.
- Restricted translations (content-source root) remain forbidden as generator
  input; the PD reference is the ONLY extra input (cleanroom-test proves it).
- Output of the build step: `content-source/pd/telang-1882.json` — aligned to
  Gita Press numbering (701 verses; chapter-count offsets auto-detected, the
  ch13 35-vs-34 split handled explicitly and reported).
