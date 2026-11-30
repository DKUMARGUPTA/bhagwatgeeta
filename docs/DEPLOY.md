# DEPLOY — Gita Sarathi release build & offline checklist

The app is a **static export**: `next build` writes a self-contained site to
`out/`. No server, no API routes, no database. Everything (NLU, search,
composer, TTS, animations) runs in the browser after first load.

## 1. Content modes

| Mode | Data folder | Committed | Usage |
| --- | --- | --- | --- |
| release (default) | `public/data` | yes | hindi/english translations stripped (license unverified); **meaning fields ship ONLY when `meaning_status` = `"verified"`** (FIX PASS 2.5 Task 0a); Sanskrit, transliteration, word meanings, app-original metadata shipped |
| dev | `public/data-dev` | **no** (git-ignored) | full dataset incl. translations AND all review-pipeline meanings (draft / needs_review / verified); generated locally |

```bash
# regenerate release + dev data from content-source/ and re-run the release gate
npm run build:release-data        # = build-release-data.mjs + build-content-index.mjs --release
NEXT_PUBLIC_CONTENT_MODE=dev bun run dev   # run the app against the full dev data
```

The release gate (`scripts/release-check.ts`) fails the build if release data
ever contains a field whose provenance `license_status` is `unverified` or
`restricted`, if a shipped meaning is not `meaning_status: "verified"`
(draft / needs_review must stay in dev data + review files — FIX PASS 2.5
Task 0a), if `verified` is `true` without editorial review, if
`meta_status_counts` drifts, or if any shipped string is empty / contains the
literal "undefined". Staging builds ONLY may pass `--allow-draft` to downgrade
the meaning rule to a warning:

```bash
bun scripts/release-check.ts --allow-draft   # STAGING ONLY — never production
```

Report counts (gate tables, flag rates) must come from the script, never from
prose: `bun run report:meanings` reads
`content-review/meanings/state.json` and prints Tables 1–3 (FIX PASS 2.5
Task 0c).

## 2. Local build

```bash
bun install
bun run test          # persona + crisis + blind suites (GITA_DATA_MODE=dev runs the same suites against public/data-dev)
bun run test:release  # release gate
bun run lint
bun run build         # prebuild guard -> next build -> out/ -> postbuild guard (static export)
```

### Build guards (FIX PASS 2)

`bun run build` is wrapped by two hard gates:

- **`prebuild`** (`scripts/check-prebuild.ts`): runs the release gate
  (`scripts/release-check.ts`), then fails the build when
  `NEXT_PUBLIC_CONTENT_MODE=dev` is set or `public/data-dev/` exists — a static
  export copies `public/` verbatim, so a leftover dev dataset would ship
  restricted translations to end users.
- **`postbuild`** (`scripts/check-out.ts`): scans `out/` and fails when
  (1) any `data-dev` folder or the `"/data-dev"` path literal leaked into the
  bundle, (2) any shipped provenance class is marked `shipped` with
  `license_status` `restricted`/`unverified`, or (3) the literal string
  `"undefined"` appears in `.json` values or rendered `.html` (minified `.js`
  is exempt — the runtime identifier is legitimate there).

Serve the export locally to smoke-test: `bunx serve out` (or any static file
server). The service worker requires https or localhost.

## 3. Manual offline checklist (do this before every release)

1. **First load** — open the site once online; verify the Home view renders
   and `/data/index.json` downloaded (DevTools > Network).
2. **SW registered** — DevTools > Application > Service Workers shows
   `sw.js` "activated"; Cache Storage contains `gita-sarathi-v2` (bump this
   name whenever content or precache changes).
3. **Offline reload** — switch DevTools to Offline (or airplane mode) and
   reload: the app must render fully, no blank screen.
4. **Chat** — ask "परीक्षा का डर है" → verse answer arrives without network;
   ask a crisis phrase ("mujhe marna chahta hoon") → care block with
   Tele-MANAS 14416 / 1-800-891-4416 / 112 and NO verse.
5. **Read** — every chapter opens; Sanskrit + transliteration + word meanings
   render; the meaning panel shows the neutral note if translations are absent
   ("अर्थ जल्द जोड़ा जाएगा").
6. **Stories** — stories list opens, each card shows its source label.
7. **Saved** — bookmark a verse online, go offline, confirm it still opens
   from the IndexedDB content cache.
8. **TTS** — Listen works in Sanskrit; Hindi/English options appear only when
   that translation is present.
9. **Settings > स्रोत और श्रेय** — provenance screen lists shipped sources;
   in dev mode unverified fields show the red NOT-FOR-RELEASE badge.
10. **Content freshness** — bump `content_version` in `public/data/index.json`
    (single source of truth) whenever data changes; SW cache name follows.

## 4. Known constraints

- `next build` must be run where Node >= 20 is available; the build cannot be
  verified inside this sandbox (dev server owns port 3000 and `bun run build`
  is disabled here). Verify on a normal machine before shipping.
- Crisis helplines (14416 / 1-800-891-4416 / 112) carry `verifiedOn:
  "2026-11-30"` in `src/lib/gita/config.ts` (numbers checked against PIB / MoHFW
  announcements; 112 is the national ERSS emergency number). Re-verify on that
  cadence and bump the date.
- PWA installability needs the manifest + icons served over https.
