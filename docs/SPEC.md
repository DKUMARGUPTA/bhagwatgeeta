# SPEC — Gita Sarathi (गीता सारथी) original build specification

> **Provenance note:** the original build prompt was given in chat and was not
> preserved verbatim on disk. This file reconstructs the agreed specification
> from the shipped implementation, the handover report and subsequent work
> orders. Requirements below are normative; wording is reconstructed.

## Goal

An **offline-first PWA** where a user types a life problem (Hindi, Hinglish or
English) and receives a matching Bhagavad Gita verse together with its Arjuna
parallel, a modern-life example and one small action step. Reading, listening
(TTS), deterministic verse animations, bookmarks and a private journal round
out the experience. After first load, everything runs **100% on-device**.

## Hard guarantees (non-negotiable)

1. **Verse text is never AI-generated.** Sanskrit, transliteration,
   word-meanings and translations come only from the verified dataset in
   `content-source/` (gita/gita open dataset by bhagavadgita.io). LLM output is
   confined to metadata fields (themes, emotions, life situations, modern
   examples, action steps, chapter notes) and is stored as reviewable drafts
   under `content-review/`.
2. **Chat and animation run 100% locally.** The NLU, BM25 search and composer
   are pure TypeScript; animations are a deterministic Scene DSL rendered with
   the Web Animations API. No network calls in the chat path.
3. **Crisis input is answered with care, never with a verse.** Self-harm or
   harm-to-others language shows a care block with official Indian helplines
   (Tele-MANAS 14416 / 1-800-891-4416, emergency 112) — no shloka, no
   philosophy.
4. **Honesty about sources.** Every content field is traceable; nothing is
   labelled "public domain" without documented proof.
5. **Accuracy.** The app never invents a verse, chapter or number. Without a
   good match it says so and offers the closest verses.

## Architecture

- Next.js 16 App Router + TypeScript, single page (`src/app/page.tsx`), views
  switched client-side (Home / Chat / Read / Stories / Saved / Animate).
- Content: static JSON per chapter (`public/data/chNN.json`, 701 verses, Gita
  Press numbering), `index.json` carries sha256 stamps; content cached in
  IndexedDB keyed by hash.
- NLU: alias dictionaries + fuzzy matching (`nlu.ts`), emotion/domain taxonomy
  with inclusion handling, phonetic normalization for Devanagari/Roman.
- Search: field-weighted BM25 + phrase-coverage and emotion boosts
  (`search.ts`).
- Composer: empathy → Arjuna parallel → shloka → example → action step, with
  clarifying chips, follow-up intents and sticky safety state.
- Persistence: zustand + IndexedDB (bookmarks, journal, settings). Chat
  messages live in memory only.
- PWA: service worker (stale-while-revalidate for content, cache-first for
  assets) + manifest.

## Phases delivered

1. App shell, content loading, Read mode. 2. NLU + search + composer. 3.
Animations (Scene DSL). 4. TTS, themes, Saved/journal. 5. Full 701-verse
content pipeline (LLM-drafted metadata with checkpoint/retry, fallbacks
logged). 6. Search tuning + persona tests. 7. ADDENDUM v2 safety, schema and
release-gate pass.
