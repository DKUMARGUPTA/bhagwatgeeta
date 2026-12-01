/**
 * v1-vs-v2 meaning comparison (FIX PASS 2.5, Task 4 report input).
 *
 * Prints a side-by-side table of meaning_hi (+ gates) for selected ids from
 * two pipeline state files, e.g.:
 *
 *   bun scripts/compare-meanings.ts \
 *     --a=content-review/meanings/state.json \
 *     --b=content-review/meanings/state-v2.json \
 *     --ids=2.22,9.22,17.15,6.16,11.40,3.9,4.7
 *
 * Counts follow the Task 0c rule: computed here, never hand-written.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argValue = (name: string, fallback = "") => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const pathOf = (v: string) => (isAbsolute(v) ? v : join(root, v));
const aPath = pathOf(argValue("a", "content-review/meanings/state.json"));
const bPath = pathOf(argValue("b", "content-review/meanings/state-v2.json"));
const ids = (argValue("ids", "") || "2.22,9.22,17.15,6.16,11.40,3.9,4.7").split(",").map((s) => s.trim());

interface Rec {
  id: string;
  status?: string;
  meaning_hi?: string;
  meaning_en?: string;
  gates?: Record<string, string>;
  regenerations?: number;
}

function load(p: string, required: boolean): Record<string, Rec> {
  if (!existsSync(p)) {
    if (required) {
      console.error(`state file missing: ${p}`);
      process.exit(1);
    }
    console.log(`(v2 state not present yet — ${p}; table shows v1 only)`);
    return {};
  }
  return JSON.parse(readFileSync(p, "utf8")).verses ?? {};
}

const A = load(aPath, true);
const B = load(bPath, false);

console.log(`=== v1 vs v2 MEANING COMPARISON ===`);
console.log(`v1: ${aPath}  (${Object.keys(A).length} verses)`);
console.log(`v2: ${bPath}  (${Object.keys(B).length} verses)`);

const headers = ["id", "v1 status", "v2 status", "v1 fid", "v2 fid", "v1 meaning_hi (truncated)", "v2 meaning_hi (truncated)"];
const rows = ids.map((id) => {
  const a = A[id];
  const b = B[id];
  const fid = (r?: Rec) => (r ? `${r.gates?.fidelity_hi ?? "-"}/${r.gates?.fidelity_en ?? "-"}` : "—");
  return [
    id,
    a?.status ?? "—",
    b?.status ?? "— (not generated)",
    fid(a),
    fid(b),
    (a?.meaning_hi ?? "").slice(0, 60) || "—",
    (b?.meaning_hi ?? "").slice(0, 60) || "—",
  ];
});
const all = [headers, ...rows];
const widths = headers.map((_, c) => Math.max(...all.map((r) => (r[c] ?? "").length)));
const line = (r: string[]) => r.map((cell, c) => (cell ?? "").padEnd(widths[c])).join("  |  ");
console.log("\n" + line(headers));
console.log(widths.map((w) => "-".repeat(w)).join("-+-"));
for (const r of rows) console.log(line(r));

const changed = ids.filter((id) => A[id]?.meaning_hi && B[id]?.meaning_hi && A[id].meaning_hi !== B[id].meaning_hi).length;
const generated = ids.filter((id) => Boolean(B[id]?.meaning_hi)).length;
console.log(`\nv2 generated: ${generated}/${ids.length} selected ids; meaning_hi changed vs v1: ${changed}/${generated || 0}`);
