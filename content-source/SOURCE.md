# Content Source — Verse Text & Translations

These files are the **verified source** for every verse that ships in
`public/data/*.json`. The app NEVER generates verse text; the LLM is only
allowed to draft surrounding metadata (themes, emotions, life-situation
phrases, modern examples, action steps, context) which is stored as clearly
separate fields and can be re-reviewed via `content-review/`.

## Origin

- Repository: https://github.com/gita/gita ("Bhagavad Gita in JSON", by bhagavadgita.io / vedics)
- Files copied: `verse.json`, `translation.json`, `chapters.json`, `authors.json`, `languages.json`
- License: Public domain (Unlicense) — see LICENSE in that repository.
- Edition/numbering: Gita Press tradition — **701 shlokas** (Chapter 9 has 34 shlokas).
- Speaker lines (उवाच) are part of the traditional Sanskrit text and are kept.

## Translation authors used

| Language | Author | Notes |
| --- | --- | --- |
| Hindi | Swami Ramsukhdas | Gita Press / Sadhak Sanjivani tradition |
| English | Swami Sivananda | Divine Life Society rendering |

`verse.json` additionally provides romanized transliteration and per-word
meanings (English) for every verse; both are copied verbatim.

## Join rule

`translation.json` rows are keyed by the global verse id (`verse_id` /
`verseNumber`), **not** by chapter-verse number. Join on `verse.json` → `id`.

## Derived content (LLM-drafted, reviewable)

- `themes`, `emotions`, `life_situations`, `example_hi/en`, `action_step_hi/en`,
  `context_hi`, `related` — drafted by `scripts/draft-metadata.mjs`,
  applied by `scripts/apply-metadata.mjs`, logged in `content-review/review.csv`.
- The 12 hand-authored sample verses keep their reviewed metadata untouched.
