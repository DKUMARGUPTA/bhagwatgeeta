# Gita Sarathi — Content DB

**Text only.** No images, fonts, audio or video live here. All artwork ships with the app bundle.

## Files
| File | Purpose |
| --- | --- |
| `index.json` | Version, chapter metadata, sha256 + byte size of every content file |
| `ch01..ch18.json` | One file per chapter, lazy-loaded (only chapters with `available: true` ship in this phase) |
| `synonyms.json` | On-device emotion/domain dictionary + stopwords + Devanagari→Roman hints |
| `templates.json` | Chat framing text (empathy, clarify, follow-ups) |
| `motifs.json` | Deterministic token→motif lookup for the Shloka→Scene engine (phase 3) |
| `stories.json` | Stories, each labelled `gita_context` / `mahabharata` / `modern` |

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

## Updating content
1. Edit the relevant `chNN.json`.
2. Run `bun run scripts/build-content-index.mjs` to refresh checksums.
3. The app compares `content_version` and re-downloads only changed chapter files in the background.

## Accuracy rule
Never invent a verse, chapter number, or verse number. Never present a modern or folk story as
part of the Gita. Never make medical, legal or miracle claims.
