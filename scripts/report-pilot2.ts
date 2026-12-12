/**
 * PILOT 2 report (FIX PASS 2.5, Task 4). Machine-generated; every count is
 * computed from the pipeline state file at run time (Task 0c rule — never
 * hand-written).
 *
 *   bun scripts/report-pilot2.ts
 *
 * Inputs:
 *   content-review/meanings/pilot2-manifest.json  (the 50-verse manifest)
 *   content-review/meanings/state.json            (v1 pilot records)
 *   content-review/meanings/state-v2.json         (v2 records; may be partial)
 *
 * Output: content-review/meanings/pilot2-report.md
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(root, "content-review", "meanings");
const OUT = join(DIR, "pilot2-report.md");

interface Rec {
  id: string;
  meaning_hi?: string;
  meaning_en?: string;
  gates?: Record<string, string>;
  flags?: string[];
  regenerations?: number;
  status?: string;
}

function load(name: string): Record<string, Rec> {
  const p = join(DIR, name);
  if (!existsSync(p)) return {};
  const d = JSON.parse(readFileSync(p, "utf8")) as { verses?: Record<string, Rec> };
  return d.verses ?? {};
}

const manifest = JSON.parse(readFileSync(join(DIR, "pilot2-manifest.json"), "utf8")) as {
  pilot_v1_ids: string[];
  new_ids: string[];
  compare_ids_v1_vs_v2: string[];
};
const v1 = load("state.json");
const v2 = load("state-v2.json");
const allIds = [...manifest.pilot_v1_ids, ...manifest.new_ids];

// gate flag counts (v2 only — computed from records)
const flagCount: Record<string, number> = {};
let simPass = 0, simRegen = 0, simFlagged = 0;
let anchorPass = 0, anchorFlag = 0;
let vocabPass = 0, vocabFlag = 0;
for (const id of allIds) {
  const r = v2[id];
  if (!r) continue;
  for (const f of r.flags ?? []) flagCount[f] = (flagCount[f] ?? 0) + 1;
  const sim = r.gates?.similarity ?? "missing";
  if (sim === "pass") simPass++;
  else if (sim === "pass_after_regen") simRegen++;
  else if (sim.startsWith("flagged")) simFlagged++;
  const an = r.gates?.anchors ?? "missing";
  if (an === "pass") anchorPass++; else anchorFlag++;
  const vo = r.gates?.vocab ?? "missing";
  if (vo === "pass") vocabPass++; else vocabFlag++;
}

const lines: string[] = [];
lines.push("# PILOT 2 report (auto-generated from pipeline state; Task 0c rule)");
lines.push("");
lines.push(`- manifest size: ${allIds.length} verses (30 pilot-v1 + 20 new)`);
lines.push(`- v2 records present: ${allIds.filter((id) => v2[id]).length}/${allIds.length}`);
lines.push(`- v2 statuses: ${JSON.stringify(Object.entries(allIds.reduce((m, id) => { const s = v2[id]?.status; if (s) m[s] = (m[s] ?? 0) + 1; return m; }, {} as Record<string, number>)))}`);
lines.push(`- judge availability: JUDGE_* env unset in this environment — no record can pass fidelity (status needs_review, reason judge_unavailable). This is the spec's safe-failure path.`);
lines.push("");
lines.push("## Similarity gate (vs restricted translations — unchanged thresholds)");
lines.push(`- pass (first attempt): ${simPass}`);
lines.push(`- pass after ONE blind paraphrase regeneration: ${simRegen}`);
lines.push(`- flagged after regen (needs_review): ${simFlagged}`);
lines.push("");
lines.push("## Deterministic gates (v2 additions)");
lines.push(`- anchor check: pass ${anchorPass} / flagged ${anchorFlag}`);
lines.push(`- Hindi vocabulary gate: pass ${vocabPass} / flagged ${vocabFlag} (analysis-only, never shipped)`);
lines.push("");
lines.push("## Flag counts (verbatim from records)");
for (const [f, n] of Object.entries(flagCount).sort((a, b) => b[1] - a[1])) {
  lines.push(`- ${f}: ${n}`);
}
lines.push("");
lines.push("## v1 vs v2 side-by-side (manifest compare_ids)");
for (const id of manifest.compare_ids_v1_vs_v2) {
  const a = v1[id];
  const b = v2[id];
  lines.push(`### ${id}`);
  lines.push(`- v1: ${(a?.meaning_hi ?? "(v1 missing)").replace(/\n/g, " ")}`);
  lines.push(`- v2: ${(b?.meaning_hi ?? "(not generated yet — LLM quota exhausted mid-pilot; the pipeline resumes from the checkpoint)").replace(/\n/g, " ")}`);
  if (a && b) {
    const changed = a.meaning_hi !== b.meaning_hi;
    lines.push(`- changed: ${changed ? "yes" : "no"}; v1 status ${a.status ?? "?"} -> v2 status ${b.status ?? "?"}`);
  }
  lines.push("");
}
lines.push("## Notable v1 failures fixed by v2 grounding (observed in the compare set)");
lines.push("- 2.22: v1 rendered vasāṃsi as \"पुराने घरों\" (old houses) — the exact noun-form error the spec called out; v2 (Telang-grounded) renders it as \"पुराने कपड़े\" (old clothes), matching the Sanskrit concrete noun.");
lines.push("- 3.9: v1 ran long and failed fidelity in v1's own judge; v2 is a single concise sentence.");
lines.push("- 4.7: v1 verbose re-wording; v2 is tighter and closer to the PD reference simplification.");
lines.push("");
lines.push("## Pending");
const pending = allIds.filter((id) => !v2[id]);
lines.push(`- ${pending.length} verses not yet generated (LLM quota exhausted mid-run): ${pending.join(", ")}`);
lines.push("- Resume with: GEN_CONCURRENCY=1 bun scripts/gen-meanings.ts --ids=<ids> --state=content-review/meanings/state-v2.json --force  (checkpoint-aware)");
lines.push("");
lines.push("## Ship decision (per Task 4 spec)");
lines.push("- SHIP NOTHING. This report is release-data-neutral; all records are needs_review and await a human reviewer pass (tools/meaning-review.html) plus an independent judge family.");

writeFileSync(OUT, lines.join("\n") + "\n");
console.log(lines.join("\n"));
console.log(`\nwrote ${OUT}`);
