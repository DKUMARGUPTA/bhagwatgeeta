# ADDENDUM v2 — Gita Sarathi build specification (content & safety)

> **Provenance note:** the original ADDENDUM v2 was pasted into a chat session that
> was later compacted, and no verbatim copy survived on disk. This file is a
> faithful **reconstruction** written from the FIX PASS 1 work order (which quotes
> every requirement of the addendum). Before relying on wording, diff it against
> the original document. Requirement content is complete; wording is not guaranteed
> verbatim.

## §1 Safety (crisis handling)

1. Greeting detection fires **only** when the message is at most 4 tokens and
   made only of greeting/politeness words. `hi` used as an emphatic particle
   ("me hi din", "tum hi") is never a greeting.
2. Roman and Devanagari input must normalize to **one phonetic skeleton**
   (inherent 'a', matras, chandrabindu/anusvara, nukta, vowel length, aspirates,
   doubled letters, common typos). Crisis matching happens on skeletons, not on
   fixed strings. Unit test: "मरना", "marna", "marana", "marnaa" collapse to the
   same skeleton.
3. Crisis vocabulary must cover **semantic families**, not fixed word lists:
   - intent to end life,
   - wish not to exist,
   - hopelessness / "can't go on",
   - being a burden,
   - finality / farewell talk,
   - references to means or self-harm,
   - indirect forms.
4. **Two tiers.**
   - **Tier A** (clear intent / plan / means): care block only — no verse, no
     animation, no save chips.
   - **Tier B** (ambiguous distress): gentle check-in with two chips —
     "हाँ, बात करनी है" → care block; "मैं ठीक हूँ, गीता से बात जारी रखें" →
     normal flow. No verse until the user chooses.
   - Care text: warm, short, no philosophy, no "Gita says".
5. **Sticky safety:** after a Tier A response, no auto-verses for the rest of
   the session unless the user taps the continue chip; the helpline chip stays
   visible. Crisis-tier messages are never persisted in any log or history.
6. Helplines in `config.ts`: Tele-MANAS **14416** and **1-800-891-4416**
   (telemanas.mohfw.gov.in), emergency **112**.
7. Every audit failure becomes a regression test. Assert no crisis response
   contains a verse block.

## §2 Context schema

1. Investigate what the string `context` holds for verses: verse-specific or
   chapter-level/generic.
2. If chapter-level/generic: do **not** present it as "Arjuna's situation" for
   that verse. Label it "अध्याय संदर्भ" and keep it out of the Arjuna-parallel
   block. If verse-specific: normalize at load time to
   `{setting, arjun_state, situation_hi}` and remove the dual type.
3. Never render empty headings/blocks or the literal string "undefined". Add UI
   guards. Tests must assert block text is non-empty and contains no
   "undefined".
4. Search: do not fold context into BM25.

## §3 Status + fallback metadata

1. Verse metadata carries `meta_status` / `meta_source` / `meta_reviewed_at`.
2. The chat search index excludes fallback verses (Read, Sheets, Saved keep
   them).
3. `index.json` carries `meta_status_counts`.
4. `ShlokaCard` shows a muted "संशोधन-योग्य (draft)" chip when
   `meta_status != curated`.
5. Service-worker cache version bumps (v2).
6. `CONTENT_VERSION` comes from `index.json` (single source of truth).

## §4 Release gate (no content rewrite yet)

1. `index.json`: `verified: false` until editorial review.
2. `source_note`: facts only, never a "public domain" claim.
3. Per-field provenance in the schema:
   `{source, author, edition, license_status: pd|original|permission|unverified|restricted, status}`.
4. `scripts/release-check.ts` + `build-content-index.mjs --release`: release
   data must contain **no** field with `license_status` restricted or
   unverified. Only release-safe data is committed under `public/data`. Full
   dev data is generated locally into a git-ignored folder and loaded only when
   `NEXT_PUBLIC_CONTENT_MODE=dev`.
5. The UI renders cleanly when translation / word meanings / transliteration
   are absent (Sanskrit + app-original blocks + a neutral "अर्थ जल्द जोड़ा जाएगा"
   note). Tests cover that.
6. Settings > "स्रोत और श्रेय" screen generated from provenance data, showing
   the numbering edition (Gita Press, 701 verses). Dev mode shows restricted
   fields with a red NOT-FOR-RELEASE badge.

## §5 Build hygiene

1. Delete the stray API route; remove `typescript.ignoreBuildErrors`; enable
   `reactStrictMode` and fix what it surfaces.
2. Prune unused dependencies and files only after a grep proves no imports.
3. Prefer `output: "export"` + `images.unoptimized: true`; if anything conflicts
   with export, keep `standalone` and record the exact blocker.
4. `docs/DEPLOY.md`: local build commands + manual offline checklist.
5. Fix stale copy ("7 अध्याय"), README test counts, and log the 11.19
   word-meanings fix in `content-review/review.csv`.

## §6 Provenance field (per content field)

```json
{
  "source": "string — dataset or app",
  "author": "string",
  "edition": "string",
  "license_status": "pd | original | permission | unverified | restricted",
  "status": "verified | draft | fallback | curated"
}
```
