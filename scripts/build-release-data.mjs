#!/usr/bin/env node
/**
 * Release-gate data builder (ADDENDUM v2 §4d + FIX PASS 2.5 Task 0a).
 *
 * public/data/      = RELEASE-SAFE data (committed). Fields whose provenance
 *                     license_status is restricted/unverified (hindi/english)
 *                     are stripped. Meaning fields (meaning_hi / meaning_en /
 *                     key_terms) ship ONLY when meaning_status = "verified"
 *                     — draft / needs_review stay in dev data + review files.
 * public/data-dev/  = FULL dev data (git-ignored), loaded only when
 *                     NEXT_PUBLIC_CONTENT_MODE=dev.
 *
 * The dev dataset is rebuilt from the CURRENT release verses enriched with
 * (a) the restricted translations (hindi/english) from content-source/base/
 *     (matched by verse id) and (b) the review-pipeline meanings from
 *     content-review/meanings/state.json (any status: draft / needs_review /
 *     verified) — so dev mode always tests the exact shipped records plus the
 *     stripped fields, never a stale copy. A mode-specific index.json is
 *     written with recomputed sha256 stamps so the app's IDB cache keys stay
 *     correct in dev mode.
 *
 * Run: node scripts/build-release-data.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");
const devDir = join(root, "public", "data-dev");
const baseDir = join(root, "content-source", "base");

const provenance = JSON.parse(readFileSync(join(root, "content-source", "PROVENANCE.json"), "utf8"));

// fields that must NOT appear in release data (unverified license)
const UNVERIFIED_CLASSES = new Set(
  Object.entries(provenance.classes)
    .filter(([, cls]) => cls.license_status === "restricted" || cls.license_status === "unverified")
    .map(([name]) => name)
);

// FIX PASS 2.5 Task 0a: review-pipeline state (draft / needs_review / verified
// meanings). Release data keeps VERIFIED meanings only; the dev build restores
// every record from here so nothing is lost.
const statePath = join(root, "content-review", "meanings", "state.json");
const meaningState = existsSync(statePath)
  ? JSON.parse(readFileSync(statePath, "utf8"))
  : { verses: {} };
const MEANING_FIELDS = [
  "meaning_hi",
  "meaning_en",
  "key_terms",
  "meaning_status",
  "meaning_reviewed_by",
  "meaning_reviewed_at",
];

/** Release verses keep meaning fields only when meaning_status = "verified". */
function stripUnverifiedMeanings(rel) {
  if (rel.meaning_status !== "verified") {
    for (const f of MEANING_FIELDS) delete rel[f];
  }
  return rel;
}

/** Dev verses get the review-pipeline record (any status) when the release
 *  verse does not already carry verified meanings. */
function enrichDevMeanings(dev) {
  if (dev.meaning_status === "verified") return dev;
  const rec = meaningState.verses[dev.id];
  if (!rec || !rec.meaning_hi) return dev;
  dev.meaning_hi = rec.meaning_hi;
  if (rec.meaning_en) dev.meaning_en = rec.meaning_en;
  if (rec.key_terms?.length) dev.key_terms = rec.key_terms;
  dev.meaning_status = rec.status; // "draft" | "needs_review" — honest for dev
  return dev;
}
const STRIP_FIELDS = Object.entries(provenance.verse_fields)
  .filter(([field, cls]) => UNVERIFIED_CLASSES.has(cls))
  .map(([field]) => field);

console.log(`release strip fields: ${STRIP_FIELDS.join(", ")}`);

const AUX = ["synonyms.json", "templates.json", "stories.json", "motifs.json"];

function provenanceCopy(mode) {
  const copy = JSON.parse(JSON.stringify(provenance));
  for (const cls of Object.values(copy.classes)) {
    if (mode === "dev") {
      cls.shipped = true; // dev shows everything, unverified with a badge
    }
  }
  copy.mode = mode;
  return copy;
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

mkdirSync(devDir, { recursive: true });

/** Build the full (dev) verse: current release record + restricted fields
 *  restored from content-source/base (the pre-strip source of truth). */
function enrichDevVerse(relVerse, baseIndex) {
  const dev = { ...relVerse };
  const base = baseIndex.get(relVerse.id);
  if (base) {
    for (const f of STRIP_FIELDS) {
      if (base[f] !== undefined && dev[f] === undefined) dev[f] = base[f];
    }
  }
  return dev;
}

const devFiles = {};

for (let c = 1; c <= 18; c++) {
  const name = `ch${String(c).padStart(2, "0")}.json`;
  const src = join(dataDir, name);
  if (!existsSync(src)) continue;
  const ch = JSON.parse(readFileSync(src, "utf8"));

  // restricted-field source: content-source/base holds the full pre-strip verses
  const baseChPath = join(baseDir, name);
  const baseById = new Map();
  if (existsSync(baseChPath)) {
    const baseCh = JSON.parse(readFileSync(baseChPath, "utf8"));
    for (const v of baseCh.verses) baseById.set(v.id, v);
  }

  const devVerses = [];
  const releaseVerses = [];
  for (const v of ch.verses) {
    devVerses.push(enrichDevMeanings(enrichDevVerse(v, baseById)));
    const rel = { ...v };
    for (const f of STRIP_FIELDS) delete rel[f];
    releaseVerses.push(stripUnverifiedMeanings(rel));
  }

  const releaseBuf = `${JSON.stringify({ ...ch, verses: releaseVerses }, null, 2)}\n`;
  const devBuf = `${JSON.stringify({ ...ch, verses: devVerses }, null, 2)}\n`;
  writeFileSync(src, releaseBuf, "utf8");
  writeFileSync(join(devDir, name), devBuf, "utf8");
  devFiles[name] = { sha256: sha256(devBuf), bytes: Buffer.byteLength(devBuf) };

  const missing = devVerses.filter((v) => STRIP_FIELDS.some((f) => v[f] === undefined));
  if (missing.length > 0) {
    console.warn(`  warn: ${name}: ${missing.length} dev verse(s) missing a restricted field (no base record)`);
  }
}

// aux + provenance copies
for (const f of AUX) {
  const src = join(dataDir, f);
  if (existsSync(src)) copyFileSync(src, join(devDir, f));
}
writeFileSync(join(dataDir, "provenance.json"), `${JSON.stringify(provenanceCopy("release"), null, 2)}\n`, "utf8");
writeFileSync(join(devDir, "provenance.json"), `${JSON.stringify(provenanceCopy("dev"), null, 2)}\n`, "utf8");

// mode-specific index.json for dev (hashes recomputed over the dev files)
const indexPath = join(dataDir, "index.json");
if (existsSync(indexPath)) {
  const index = JSON.parse(readFileSync(indexPath, "utf8"));
  const devIndex = { ...index, mode: "dev", note: "DEV dataset — full fields, git-ignored, NOT for release." };
  devIndex.files = { ...(devIndex.files ?? {}) };
  for (const [name, meta] of Object.entries(devIndex.files)) {
    const devPath = join(devDir, name);
    if (devFiles[name]) {
      devIndex.files[name] = devFiles[name];
    } else if (existsSync(devPath)) {
      const buf = readFileSync(devPath);
      devIndex.files[name] = { sha256: sha256(buf), bytes: buf.length };
    }
  }
  writeFileSync(join(devDir, "index.json"), `${JSON.stringify(devIndex, null, 2)}\n`, "utf8");
  console.log("dev index.json written (recomputed hashes)");
}

console.log(`release data written to public/data (hindi/english stripped; meanings only when verified)`);
console.log(`dev data written to public/data-dev (full, git-ignored; meanings from review state)`);
