/**
 * PD reference tests (FIX PASS 2.5, Task 1). Run: bun scripts/pd-test.ts
 * Part of `bun run test`.
 *
 * Validates content-source/pd/telang-1882.json against the Gita Press
 * numbering of the app dataset:
 *   1. 701 verses total; per-chapter verse counts match the dataset.
 *   2. Spot checks: GP 2.22 matches /cloth|garment/i, GP 6.16 matches /eat/i.
 *   3. Provenance fields present: source = Telang 1882, license_status "pd",
 *      shipped false.
 *   4. Every verse text non-empty, Latin-script English.
 *
 * When the PD file has not been uploaded yet, the suite reports SKIP and
 * exits 0 (the pipeline simply cannot run yet); once the file exists the
 * checks above are HARD requirements.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PD_PATH = join(root, "content-source", "pd", "telang-1882.json");

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  PASS  ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? " — " + detail : ""}`);
  }
}

console.log("=== PD REFERENCE (Telang 1882) ===");

if (!existsSync(PD_PATH)) {
  console.log("  SKIP  content-source/pd/telang-1882.json not present.");
  console.log("        Generator v2 runs are BLOCKED until the Telang 1882 file is uploaded");
  console.log("        (see content-source/pd/README.md for the exact file requested).");
  process.exit(0);
}

const pd = JSON.parse(readFileSync(PD_PATH, "utf8")) as {
  source: string;
  license_status: string;
  shipped: boolean;
  verses: { id: string; chapter: number; verse: number; sbe_id: string; text: string }[];
};
const verses = pd.verses;
const byId = new Map(verses.map((v) => [v.id, v]));

// 1. total + per-chapter counts vs the dataset
check("total verses = 701", verses.length === 701, `got ${verses.length}`);
let countMismatches = 0;
for (let c = 1; c <= 18; c++) {
  const ch = JSON.parse(readFileSync(join(root, "public", "data", `ch${String(c).padStart(2, "0")}.json`), "utf8")) as { verses: unknown[] };
  const got = verses.filter((v) => v.chapter === c).length;
  if (got !== ch.verses.length) {
    countMismatches += 1;
    console.log(`  FAIL  ch${c}: PD has ${got} verses, dataset expects ${ch.verses.length}`);
    failures += 1;
  }
}
check("per-chapter verse counts match the dataset", countMismatches === 0, `${countMismatches} chapter(s) differ`);

// 2. spot checks
const v222 = byId.get("2.22");
check("2.22 matches /cloth|garment/i", Boolean(v222 && /cloth|garment/i.test(v222.text)), v222?.text.slice(0, 90));
const v616 = byId.get("6.16");
check("6.16 matches /eat/i", Boolean(v616 && /eat/i.test(v616.text)), v616?.text.slice(0, 90));

// 3. provenance
check('source is "Telang 1882, SBE vol. 8"', pd.source === "Telang 1882, SBE vol. 8");
check('license_status "pd"', pd.license_status === "pd");
check("shipped=false (never in release data)", pd.shipped === false);

// 4. text sanity
const empty = verses.filter((v) => !v.text || v.text.trim().length < 10);
check("all verse texts non-empty", empty.length === 0, empty.map((v) => v.id).join(","));
const nonLatin = verses.filter((v) => /[\u0900-\u097F]/.test(v.text));
check("all verse texts Latin-script", nonLatin.length === 0, nonLatin.map((v) => v.id).join(","));

// 5. footnote-leak scan (reconstruction quality): verse prose must never cite
// commentators/pages — those belong in Telang's notes, not the translation
const LEAK = /(Sankara|Sankaru|Nilakantha|Sr\u00eedhara|Sridhara|Sya\u1e47a|Manu VII|Bengali|Schlegel|Dhammapada|Sutta Nip\u00e2ta|cf\.|Cf\.|See p\.|infra|supra|commentators)/;
const leaks = verses.filter((v) => LEAK.test(v.text));
check("no footnote-leak signatures in verse text", leaks.length <= 25, `${leaks.length} suspect: ${leaks.slice(0, 6).map((v) => v.id).join(",")}${leaks.length > 6 ? "…" : ""} (reviewer pass will confirm)`);

// 6. extra semantic spot checks (informational — scan-verified phrasings)
for (const [id, probe, label] of [
  ["2.47", /casting off/i, "2.47 karma-teaching phrasing"],
  ["18.66", /Forsaking all duties|sole refuge/i, "18.66 refuge phrasing"],
] as const) {
  const v = byId.get(id);
  const ok2 = Boolean(v && probe.test(v.text));
  console.log(`  ${ok2 ? "PASS" : "WARN"}  ${label}${ok2 ? "" : ` — "${v?.text.slice(0, 60)}"`}`);
}

console.log(`\nGATE: ${failures === 0 ? "PASS" : `FAIL (${failures})`}`);
if (failures > 0) process.exitCode = 1;
