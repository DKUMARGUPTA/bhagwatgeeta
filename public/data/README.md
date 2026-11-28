# Gita Sarathi — Content DB

**Text only.** No images, fonts, audio or video live here. All artwork ships with the app bundle.

## Files
| File | Purpose |
| --- | --- |
| `index.json` | Version, chapter metadata, sha256 + byte size of every content file |
| `ch01..ch18.json` | One file per chapter, lazy-loaded (chapters with `available: true` ship) |
| `synonyms.json` | On-device emotion/domain dictionary + stopwords + Devanagari→Roman hints |
| `templates.json` | Chat framing text (empathy, clarify, follow-ups) |
| `motifs.json` | Deterministic token→motif lookup + palettes for the Shloka→Scene engine |
| `stories.json` | Stories, each labelled `gita_context` / `mahabharata` / `modern` |

## Pipeline (all phases)
| Phase | What ships | Where |
| --- | --- | --- |
| 1 | Schema, 12 verses, NLU + BM25 search + composer, safety, Home + Chat | `src/lib/gita/*` |
| 2 | Read mode, Stories, Bookmarks/Journal, TTS with line-synced highlight | `src/components/gita/*` |
| 3 | Shloka→Scene engine, validator, auto-composer, 7 hand-authored scenes, Animate tab, share-as-image | `src/lib/gita/anim/*`, `src/components/gita/anim/*`, `verse.scene` |
| 4 | Service worker (production), optional AI polish (own OpenRouter key, framing text only), a11y | `public/sw.js`, `src/lib/gita/aiPolish.ts` |
| 5 | LLM metadata drafting (zod-validated) + review CSV + `--apply` gate | `scripts/generate-metadata.ts`, `content-review/` |

### Scene DSL (Phase 3)
`verse.scene` is optional. When absent, the player composes one deterministically
from `emotions` → palette, Sanskrit/Hindi tokens → motifs (max 3) and the verse
shape → template (`dialogue`, `transformation`, `cycle`, `cause-effect`,
`contrast`, `expansion`, `single-symbol`). Every scene passes
`validateScene()` before playback; malformed beats are dropped or auto-fixed.

### Content updates (Phase 5)
1. Edit `chNN.json` (verse text from a trusted edition only).
2. `bun run scripts/build-content-index.mjs` — refreshes sha256 keys; devices pick up changed files automatically.
3. Optional: `bun run scripts/generate-metadata.ts` drafts metadata for verses that are missing it → review in `content-review/review.csv` → apply with `--apply`.

## Verification status

> **WARNING — verify before release.** Sanskrit text and Hindi meanings in this sample dataset
> must be checked against a trusted edition (for example Gita Press, Gorakhpur, or a
> scholarly critical edition) before shipping. `index.json` carries `"verified": false`
> until that review is complete.

The engine **never** generates verse text. If a verse is not in the database, the app says so
and shows the closest verses instead of inventing a citation.

## Source attribution
Shrimad Bhagavad Gita — 700 verses, 18 chapters. The scripture text is in the public domain.
This repository stores only text and metadata; modern examples and stories are clearly labelled
as illustrations and are **not** presented as part of the Gita.

## Accuracy rule
Never invent a verse, chapter number, or verse number. Never present a modern or folk story as
part of the Gita. Never make medical, legal or miracle claims.

## Testing
`bun scripts/persona-test.ts` runs 67 persona-driven cases (student, housewife,
businessman, professional, devotee, teen, farmer, greetings, follow-ups, safety,
typos and noise) against the on-device engine.
