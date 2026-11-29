# गीता सारथी · Gita Sarathi

An offline-first PWA: describe any life problem (Hindi, Hinglish or English) and get
a matching Bhagavad Gita verse, its Arjuna-parallel story context, a modern-life
example and one small action step. Read chapters, listen to verses, watch
deterministic verse animations, save bookmarks and keep a private journal —
**100% on-device after first load**.

## Core guarantees

- **Verse text is never generated.** Sanskrit text, transliteration, word meanings
  and translations come from a verified public-domain dataset
  (`content-source/` — see `content-source/SOURCE.md`).
- **Chat works without AI.** The NLU (alias dictionaries + fuzzy matching),
  BM25 search and answer composer all run locally in the browser.
- **Animations are deterministic.** A Scene DSL + validator + Web Animations API
  renderer produce the same scene for the same verse every time. No AI, no network.
- **Safety first.** Crisis language (self-harm etc.) never produces a verse —
  it shows a caring message with Tele-MANAS 14416 / 112 helplines.
- **Optional AI polish is OFF by default** and only paraphrases retrieved text
  (user's own OpenRouter key). Verse text is always rendered from the content DB.
- **Hindi-first UI** with an English toggle; Hinglish input supported everywhere.

## Content pipeline (Phase 5)

```
content-source/            verified public-domain dataset (gita/gita, unlicense)
  ├── verse.json           701 shlokas: Sanskrit text, transliteration, word meanings
  ├── translation.json     Hindi: Swami Ramsukhdas · English: Swami Sivananda
  └── base/chNN.json       normalized chapter files (built, not shipped)

scripts/build-full-content.mjs    dataset → base chapters (speaker detection, text cleanup)
scripts/draft-metadata.ts         LLM drafts THEMES/EMOTIONS/LIFE_SITUATIONS/EXAMPLES/CONTEXT
                                  (batched, checkpointed in content-review/drafts/, resumable)
scripts/apply-metadata.ts         merge drafts → public/data/chNN.json, compute related,
                                  fallback metadata, refresh index.json, review.csv
scripts/build-content-index.mjs   sha256 + size for every shipped file → index.json
scripts/persona-test.ts           persona-driven engine tests (student, housewife,
                                  businessman, professional, devotee, teen, farmer,
                                  greetings, follow-ups, safety, typos)
```

Numbering follows the Gita Press tradition: **701 shlokas** (Chapter 9 has 34).
LLM output is limited to metadata fields and is reviewable in
`content-review/review.csv`; hand-authored sample verses are never overwritten.

## Run

```bash
bun install
bun run dev          # http://localhost:3000
bun ./scripts/persona-test.ts     # engine tests
bun run lint
```

## Tech

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui ·
zustand (persisted to IndexedDB) · custom IndexedDB content cache with
versioned sha256 index · service worker + manifest for offline PWA ·
Web Speech API for verse listening (hi-IN / en-IN, male & female voice hints).

## Legal & authenticity

- Shloka text: public domain scripture (dataset by bhagavadgita.io, Unlicense).
- Hindi translation: Swami Ramsukhdas (Gita Press tradition, public domain).
- English translation: Swami Sivananda (public domain).
- Chapter summaries and modern examples are edited content, flagged for review.
- The app provides spiritual guidance only — never medical, psychiatric or
  legal advice; crisis situations route to official helplines.
