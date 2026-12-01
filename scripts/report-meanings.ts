/**
 * Script-computed meaning-report tables (FIX PASS 2.5 Task 0c).
 *
 * ALL report counts must be computed by this script from the review-pipeline
 * state file — never hand-written in prose. Run:
 *
 *   bun scripts/report-meanings.ts                       # v1 pilot state
 *   bun scripts/report-meanings.ts --state=PATH          # any state file
 *   bun scripts/report-meanings.ts --quiet               # tables only
 *
 * Output:
 *   Table 1 — status counts (draft / needs_review / verified)
 *   Table 2 — gate outcomes (similarity, fidelity hi/en, oracle hi/en)
 *   Table 3 — per-verse gate matrix
 *   Flag rates derived from the same numbers.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argValue = (name: string, fallback = "") => {
  const prefix = `--${name}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};
const QUIET = args.includes("--quiet");
const stateArg = argValue("state");
const statePath = stateArg
  ? isAbsolute(stateArg)
    ? stateArg
    : join(root, stateArg)
  : join(root, "content-review", "meanings", "state.json");

interface GateRecord {
  id: string;
  priority: string;
  status: string;
  attempts?: number;
  regenerations?: number;
  meaning_hi?: string;
  meaning_en?: string;
  gates?: {
    similarity?: string;
    similarity_detail?: string[];
    fidelity_hi?: string;
    fidelity_en?: string;
    oracle_hi?: string;
    oracle_en?: string;
  };
  flags?: string[];
  error?: string;
}

if (!existsSync(statePath)) {
  console.error(`state file not found: ${statePath}`);
  process.exitCode = 1;
  process.exit(process.exitCode);
}

const state = JSON.parse(readFileSync(statePath, "utf8")) as {
  verses: Record<string, GateRecord>;
};
const records = Object.values(state.verses).sort((a, b) =>
  a.id.localeCompare(b.id, "en", { numeric: true })
);

if (records.length === 0) {
  console.log(`no records in ${statePath}`);
  process.exit(0);
}

// ---------- Table 1: status counts ----------
const statusCounts: Record<string, number> = {};
for (const r of records) statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;

// ---------- Table 2: gate outcomes ----------
const simCounts: Record<string, number> = {};
const fidHiCounts: Record<string, number> = {};
const fidEnCounts: Record<string, number> = {};
const orcHiCounts: Record<string, number> = {};
const orcEnCounts: Record<string, number> = {};
const bump = (m: Record<string, number>, k: string | undefined) => {
  const key = k ?? "missing";
  m[key] = (m[key] ?? 0) + 1;
};
for (const r of records) {
  bump(simCounts, r.gates?.similarity);
  bump(fidHiCounts, r.gates?.fidelity_hi);
  bump(fidEnCounts, r.gates?.fidelity_en);
  bump(orcHiCounts, r.gates?.oracle_hi);
  bump(orcEnCounts, r.gates?.oracle_en);
}

const pct = (n: number, d: number) => (d === 0 ? "—" : `${((n / d) * 100).toFixed(1)}%`);

function table(title: string, headers: string[], rows: string[][]) {
  const all = [headers, ...rows];
  const widths = headers.map((_, c) => Math.max(...all.map((r) => (r[c] ?? "").length)));
  const line = (r: string[]) => r.map((cell, c) => (cell ?? "").padEnd(widths[c])).join("  ");
  console.log(`\n${title}`);
  console.log(line(headers));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const r of rows) console.log(line(r));
}

console.log(`=== MEANING PIPELINE REPORT (script-computed) ===`);
console.log(`state file: ${statePath}`);

table("Table 1 — status counts", ["status", "count", "share"], [
  ...Object.entries(statusCounts).map(([k, v]) => [k, String(v), pct(v, records.length)]),
  ["TOTAL", String(records.length), "100%"],
]);

const totalJudgments = records.length * 2;
const fidOkCells = (fidHiCounts["ok"] ?? 0) + (fidEnCounts["ok"] ?? 0);
const bothOk = records.filter((r) => r.gates?.fidelity_hi === "ok" && r.gates?.fidelity_en === "ok").length;

// one row per gate, one column per possible verdict (union, fixed order so the
// numbers always align under the headers)
const VERDICTS = ["pass", "pass_after_regen", "flagged", "ok", "fail", "error", "same", "different", "missing"];
const gateRows: [string, Record<string, number>][] = [
  ["similarity", simCounts],
  ["fidelity_hi", fidHiCounts],
  ["fidelity_en", fidEnCounts],
  ["oracle_hi", orcHiCounts],
  ["oracle_en", orcEnCounts],
];
table(
  "Table 2 — gate outcomes (count of verses per verdict)",
  ["gate", ...VERDICTS],
  gateRows.map(([gate, m]) => [gate, ...VERDICTS.map((v) => String(m[v] ?? 0))])
);

console.log(
  `\nfidelity ok cells: ${fidOkCells}/${totalJudgments} (${pct(fidOkCells, totalJudgments)}) — both-languages ok: ${bothOk}/${records.length} verses (${pct(bothOk, records.length)})`
);
console.log(
  `flag rate (needs_review): ${statusCounts["needs_review"] ?? 0}/${records.length} (${pct(statusCounts["needs_review"] ?? 0, records.length)})`
);
console.log(
  `regenerated verses: ${records.filter((r) => (r.regenerations ?? 0) > 0).length}/${records.length}`
);

// ---------- Table 3: per-verse matrix ----------
table(
  "Table 3 — per-verse gate matrix",
  ["id", "priority", "status", "sim", "fid_hi", "fid_en", "orc_hi", "orc_en", "regen"],
  records.map((r) => [
    r.id,
    r.priority,
    r.status,
    r.gates?.similarity ?? "—",
    r.gates?.fidelity_hi ?? "—",
    r.gates?.fidelity_en ?? "—",
    r.gates?.oracle_hi ?? "—",
    r.gates?.oracle_en ?? "—",
    String(r.regenerations ?? 0),
  ])
);

if (!QUIET) {
  console.log(
    `\nNOTE (Task 0c): every count above is computed from ${statePath} at run time.`
  );
}
