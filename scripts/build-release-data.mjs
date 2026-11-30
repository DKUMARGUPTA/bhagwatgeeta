#!/usr/bin/env node
/**
 * Release-gate data builder (ADDENDUM v2 §4d).
 *
 * public/data/      = RELEASE-SAFE data (committed). Fields whose provenance
 *                     license_status is restricted/unverified (hindi/english)
 *                     are stripped.
 * public/data-dev/  = FULL dev data (git-ignored), loaded only when
 *                     NEXT_PUBLIC_CONTENT_MODE=dev.
 *
 * Run: node scripts/build-release-data.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");
const devDir = join(root, "public", "data-dev");

const provenance = JSON.parse(readFileSync(join(root, "content-source", "PROVENANCE.json"), "utf8"));

// fields that must NOT appear in release data (unverified license)
const UNVERIFIED_CLASSES = new Set(
  Object.entries(provenance.classes)
    .filter(([, cls]) => cls.license_status === "restricted" || cls.license_status === "unverified")
    .map(([name]) => name)
);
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

mkdirSync(devDir, { recursive: true });

for (let c = 1; c <= 18; c++) {
  const name = `ch${String(c).padStart(2, "0")}.json`;
  const src = join(dataDir, name);
  if (!existsSync(src)) continue;
  const ch = JSON.parse(readFileSync(src, "utf8"));

  const devVerses = [];
  const releaseVerses = [];
  for (const v of ch.verses) {
    const dev = { ...v };
    for (const f of STRIP_FIELDS) delete dev[`_${f}_removed`];
    devVerses.push(dev);
    const rel = { ...v };
    for (const f of STRIP_FIELDS) delete rel[f];
    releaseVerses.push(rel);
  }

  writeFileSync(join(devDir, name), `${JSON.stringify({ ...ch, verses: devVerses }, null, 2)}\n`, "utf8");
  writeFileSync(src, `${JSON.stringify({ ...ch, verses: releaseVerses }, null, 2)}\n`, "utf8");
}

// aux + provenance copies
for (const f of AUX) {
  const src = join(dataDir, f);
  if (existsSync(src)) copyFileSync(src, join(devDir, f));
}
writeFileSync(join(dataDir, "provenance.json"), `${JSON.stringify(provenanceCopy("release"), null, 2)}\n`, "utf8");
writeFileSync(join(devDir, "provenance.json"), `${JSON.stringify(provenanceCopy("dev"), null, 2)}\n`, "utf8");

console.log(`release data written to public/data (hindi/english stripped)`);
console.log(`dev data written to public/data-dev (full, git-ignored)`);
