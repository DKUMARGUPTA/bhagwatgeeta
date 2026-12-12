/**
 * Apply reviewed meanings (FIX PASS 2, Task 2 review loop).
 *
 * Reads content-review/meanings-review.csv (written by gen-meanings.ts, edited
 * by a human reviewer) and applies rows with decision accept|edit to
 * public/data/*.json:
 *   - accept      -> meaning fields from the generated columns
 *   - edit        -> meaning fields from hindi_final / english_final (key_terms
 *                    taken from the generated column unless notes says
 *                    "key_terms:<json>")
 * Both set meaning_status="verified", meaning_reviewed_by, meaning_reviewed_at.
 * Rows with decision reject (or empty) are skipped.
 *
 * Also refreshes translit_iast (deterministic) for any verse that now carries
 * meanings but lacks the field.
 *
 * Usage: node scripts/apply-meaning-review.ts --reviewer="Name" [--csv=path]
 *        [--data=path-to-public-data-dir] [--state=path-to-state.json]
 *        (--data default public/data; --state default
 *        content-review/meanings/state.json. Override BOTH only for
 *        round-trip tests on copies — never point them at anything you do
 *        not intend to mark verified)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toIAST } from "./transliterate";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const args = process.argv.slice(2);
const argValue = (name: string, fallback = "") => {
  const prefix = `--${name}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};
const REVIEWER = argValue("reviewer", "human-review");
const CSV_PATH = argValue("csv", join(root, "content-review", "meanings-review.csv"));
const DATA_DIR = argValue("data", dataDir);
const STATE_PATH = argValue("state", join(root, "content-review", "meanings", "state.json"));

if (!existsSync(CSV_PATH)) {
  console.error(`review csv not found: ${CSV_PATH}`);
  process.exitCode = 1;
  process.exit(process.exitCode);
}

/** Minimal CSV parser: quoted fields with "" escapes, comma-separated. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const rows = parseCsv(readFileSync(CSV_PATH, "utf8"));
const header = rows[0];
const col = (name: string) => header.indexOf(name);
const cId = col("id");
const cDecision = col("decision");
const cHi = col("meaning_hi");
const cEn = col("meaning_en");
const cTerms = col("key_terms");
const cHiFinal = col("hindi_final");
const cEnFinal = col("english_final");
const cNotes = col("notes");
const cMisaligned = col("ref_misaligned");

if (cId < 0 || cDecision < 0) {
  console.error("csv missing id/decision columns");
  process.exit(1);
}

/** ref_misaligned cell: the offline review tool writes "true" when the
 *  reviewer marked "reference looks wrong" (FIX PASS 2.6 Task 4). */
function misaligned(row: string[]): boolean {
  if (cMisaligned < 0) return false;
  return ["true", "yes", "1"].includes((row[cMisaligned] ?? "").trim().toLowerCase());
}

let applied = 0;
let skipped = 0;
let blockedMisaligned = 0;
const appliedIds = new Set<string>();

for (let r = 1; r < rows.length; r++) {
  const row = rows[r];
  const id = row[cId]?.trim();
  const decision = (row[cDecision] ?? "").trim().toLowerCase();
  if (!id || (decision !== "accept" && decision !== "edit")) {
    skipped += 1;
    continue;
  }
  // FIX PASS 2.6 Task 4 rule: a verse flagged ref_misaligned can only be
  // accepted AFTER an edit — a plain accept of a misaligned reference would
  // verify a meaning grounded on the wrong English text.
  if (decision === "accept" && misaligned(row)) {
    blockedMisaligned += 1;
    console.log(`  BLOCKED ${id}: ref_misaligned=true with decision=accept — edit the meaning first, then re-export`);
    continue;
  }
  appliedIds.add(id);
}

for (let c = 1; c <= 18; c++) {
  const name = `ch${String(c).padStart(2, "0")}.json`;
  const p = join(DATA_DIR, name);
  if (!existsSync(p)) continue;
  const ch = JSON.parse(readFileSync(p, "utf8"));
  let touched = false;
  for (const v of ch.verses) {
    if (!appliedIds.has(v.id)) continue;
    const row = rows.find((x) => x[cId] === v.id)!;
    const decision = (row[cDecision] ?? "").trim().toLowerCase();
    const hi = decision === "edit" && row[cHiFinal]?.trim() ? row[cHiFinal].trim() : row[cHi]?.trim() ?? "";
    const en = decision === "edit" && row[cEnFinal]?.trim() ? row[cEnFinal].trim() : row[cEn]?.trim() ?? "";
    let terms: { sa: string; hi: string; en: string }[] = [];
    const rawTerms = row[cTerms] ?? "";
    if (rawTerms.includes("key_terms:")) {
      try {
        terms = JSON.parse(rawTerms.replace(/^key_terms:/, ""));
      } catch {
        terms = [];
      }
    } else {
      for (const part of rawTerms.split("; ").filter(Boolean)) {
        const [sa, rest] = part.split("=");
        const [hiG, enG] = (rest ?? "").split("/");
        if (sa && hiG && enG) terms.push({ sa, hi: hiG, en: enG });
      }
    }
    v.meaning_hi = hi;
    v.meaning_en = en;
    v.key_terms = terms;
    v.meaning_status = "verified";
    v.meaning_reviewed_by = REVIEWER;
    v.meaning_reviewed_at = new Date().toISOString().slice(0, 10);
    if (v.translit_iast === undefined) {
      v.translit_iast = toIAST(String(v.sanskrit ?? ""));
    }
    touched = true;
    applied += 1;
  }
  if (touched) writeFileSync(p, `${JSON.stringify(ch, null, 2)}\n`, "utf8");
}

// Sync the review-pipeline state file: accepted/edited records become
// verified (status + reviewer + date) so report-meanings.ts and
// build-release-data.mjs stay consistent with the shipped data.
let stateSynced = 0;
if (existsSync(STATE_PATH)) {
  const state = JSON.parse(readFileSync(STATE_PATH, "utf8")) as {
    verses: Record<string, Record<string, unknown>>;
  };
  const today = new Date().toISOString().slice(0, 10);
  for (const [id, rec] of Object.entries(state.verses)) {
    if (!appliedIds.has(id)) continue;
    rec.status = "verified";
    rec.reviewed_by = REVIEWER;
    rec.reviewed_at = today;
    stateSynced += 1;
  }
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

console.log(
  `applied ${applied} reviewed rows (status=verified, reviewer=${REVIEWER}); skipped ${skipped} non-accept rows; blocked ${blockedMisaligned} accept row(s) with ref_misaligned (edit required); state.json synced ${stateSynced}`
);
