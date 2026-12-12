#!/usr/bin/env node
/**
 * Stamps metadata provenance into public/data/chNN.json (ADDENDUM v2 §3):
 *   meta_status:     curated | draft | fallback
 *   meta_source:     hand-authored | llm-draft | template-fallback
 *   meta_reviewed_at: null (until editorial review)
 *
 * Sources of truth:
 *   - curated: the 12 hand-authored verses (identified by their object-shaped
 *     context, cross-checked against the fixed list below)
 *   - fallback: content-review/review.csv rows with status=fallback
 *
 * Run: node scripts/stamp-meta-status.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const CURATED = new Set([
  "2.14", "2.22", "2.47", "2.62", "2.63", "3.35", "4.7", "6.5", "6.35", "9.22", "11.32", "18.66",
]);

const FALLBACK = new Set();
{
  const csv = readFileSync(join(root, "content-review", "review.csv"), "utf8");
  for (const line of csv.split("\n").slice(1)) {
    const cols = line.split(",");
    if (cols.length >= 2 && cols[1].trim() === "fallback") FALLBACK.add(cols[0].trim());
  }
}

const counts = { curated: 0, draft: 0, fallback: 0 };
let objectContextCount = 0;

for (let c = 1; c <= 18; c++) {
  const file = join(dataDir, `ch${String(c).padStart(2, "0")}.json`);
  const ch = JSON.parse(readFileSync(file, "utf8"));
  for (const v of ch.verses) {
    const isObjectContext = v.context && typeof v.context === "object" && !Array.isArray(v.context);
    if (isObjectContext) objectContextCount += 1;
    if (CURATED.has(v.id)) {
      if (!isObjectContext) throw new Error(`curated verse ${v.id} lost its object context!`);
      v.meta_status = "curated";
      v.meta_source = "hand-authored";
      v.meta_reviewed_at = null;
      counts.curated += 1;
    } else if (FALLBACK.has(v.id)) {
      v.meta_status = "fallback";
      v.meta_source = "template-fallback";
      v.meta_reviewed_at = null;
      counts.fallback += 1;
    } else {
      v.meta_status = "draft";
      v.meta_source = "llm-draft";
      v.meta_reviewed_at = null;
      counts.draft += 1;
    }
  }
  writeFileSync(file, `${JSON.stringify(ch, null, 2)}\n`, "utf8");
}

console.log(`stamped meta_status: curated=${counts.curated} draft=${counts.draft} fallback=${counts.fallback}`);
console.log(`object-context verses found: ${objectContextCount} (expected 12)`);
if (counts.curated !== 12 || counts.draft + counts.curated + counts.fallback !== 701) {
  throw new Error("meta_status stamping sanity check failed");
}
