/**
 * Headless review-tool round trip (FIX PASS 2.5, Task 3).
 * Run: bun scripts/review-tool-test.ts   (part of `bun run test`)
 *
 * import -> edit -> export -> apply:
 *   1. extracts the pure logic block from tools/meaning-review.html and runs it
 *      in this process (no DOM, no browser),
 *   2. builds a 4-verse review JSON fixture, decides accept / edit / reject /
 *      accept+ref_misaligned (blocked),
 *   3. exports the CSV exactly as the tool's Export button does,
 *   4. runs scripts/apply-meaning-review.ts against a COPY of public/data
 *      (--data=/tmp/...) — never the real data,
 *   5. asserts the applied verses are verified with the right texts, the
 *      rejected verse is untouched, and the ref_misaligned accept is BLOCKED
 *      while a ref_misaligned EDIT still applies (FIX PASS 2.6 Task 4).
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  PASS  ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? " — " + detail : ""}`);
  }
}

console.log("=== REVIEW TOOL ROUND TRIP (headless) ===");

// 1. extract + evaluate the pure logic from the single-file tool
const html = readFileSync(join(root, "tools", "meaning-review.html"), "utf8");
const m = html.match(/\/\*REVIEW-TOOL-LOGIC-START\*\/([\s\S]*?)\/\*REVIEW-TOOL-LOGIC-END\*\//);
check("logic block present in the HTML", Boolean(m));
if (!m) process.exit(1);
const Logic = (0, eval)(`${m[1]}; ReviewToolLogic;`) as typeof globalThis.ReviewToolLogic;
check("logic exposes parseReviewJson/buildCsv", typeof Logic.parseReviewJson === "function" && typeof Logic.buildCsv === "function");

// 2. fixture review JSON (same shape gen-meanings.ts writes)
const fixture = {
  schema: ["id", "priority", "sanskrit", "meaning_hi", "meaning_en", "key_terms", "flags", "status"],
  state_file: "content-review/meanings/state-v2.json",
  pd_source: "Telang 1882, SBE vol. 8 (public domain, generator input only)",
  generated_at: "2026-11-30T00:00:00.000Z",
  verses: [
    {
      id: "2.47", priority: "curated", status: "needs_review",
      sanskrit: "कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।",
      meaning_hi: "कर्म करो, फल की चिंता मत करो।",
      meaning_en: "Do your work; release worry about results.",
      key_terms: [{ sa: "कर्म", hi: "कर्म", en: "action" }],
      flags: ["fidelity_hi:judge_unavailable"],
    },
    {
      id: "2.22", priority: "curated", status: "needs_review",
      sanskrit: "वासांसि जीर्णानि यथा विहाय नवानि गृह्णाति नरोऽपराणि।",
      meaning_hi: "जैसे मनुष्य पुराने कपड़े त्यागकर नए कपड़े लेता है।",
      meaning_en: "As a person discards worn-out garments and takes new ones.",
      key_terms: [{ sa: "वासांसि", hi: "पुराने कपड़े", en: "garments" }],
      flags: ["anchor:गृह्णाति:hi"],
    },
    {
      id: "2.13", priority: "hero", status: "draft",
      sanskrit: "देहिनोऽस्मिन्यथा देहे कौमारं यौवनं जरा।",
      meaning_hi: "इस शरीर में बचपन, जवानी और बुढ़ापा बदलते रहते हैं।",
      meaning_en: "In this body childhood, youth and old age keep changing.",
      key_terms: [],
      flags: [],
    },
    {
      id: "2.56", priority: "hero", status: "needs_review",
      sanskrit: "दुःखेष्वनुद्विग्नमनाः सुखेषु विगतस्पृहः।",
      meaning_hi: "दुःख में उद्विग्न नहीं होता, सुख में आसक्ति रहित।",
      meaning_en: "Unperturbed in sorrow, free from craving in joy.",
      key_terms: [],
      flags: [],
      ref_alignment: { flags: ["len_ratio(1.20vs0.90)"], verdict: "suspect" },
    },
  ],
};
const parsed = Logic.parseReviewJson(JSON.stringify(fixture));
check("import parses verses", parsed.verses.length === 4);
check("schema-driven field list", parsed.schema.includes("meaning_hi") && parsed.schema.includes("flags"));

// headless logic: accept guard + "next flagged" navigation (Task 4)
const fixV256 = parsed.verses.find((v) => v.id === "2.56");
check("canAccept blocks ref_misaligned verse", Logic.canAccept(fixV256, { "2.56": true }) === false && Logic.canAccept(fixV256, {}) === true);
check("alignment-audit suspect counts as flagged", Logic.hasAnyFlag(fixV256, {}) === true);
const ordered = parsed.verses; // fixture order: 2.47, 2.22, 2.13, 2.56
check(
  "nextFlaggedIndex jumps to flagged verses (pipeline flag, suspect, wrap-around)",
  Logic.nextFlaggedIndex(ordered, 0, {}) === 1 && // 2.47 has pipeline flags
    Logic.nextFlaggedIndex(ordered, 1, {}) === 3 && // 2.56 is alignment-suspect
    Logic.nextFlaggedIndex(ordered, 3, {}) === 0 // wraps around to 2.47
);

// 3. decisions: accept 2.47, edit 2.22 (with finals), reject 2.13, and
//    accept 2.56 WITH ref_misaligned — apply must BLOCK that one
const decisions = { "2.47": "accept", "2.22": "edit", "2.13": "reject", "2.56": "accept" };
const edits = { "2.22": { hi: "जैसे मनुष्य पुराने वस्त्र छोड़कर नए वस्त्र ग्रहण करता है।", en: "As a person gives up worn-out garments and takes new ones." } };
const misaligned = { "2.22": true, "2.56": true };
const csv = Logic.buildCsv(parsed.verses, decisions, "headless-test", edits, {}, misaligned);
check("export builds CSV with exact header", csv.startsWith("id,priority,sanskrit,meaning_hi,meaning_en,key_terms,flags,reviewer,decision,hindi_final,english_final,notes,ref_misaligned\n"));
const row = (id: string) => csv.split("\n").find((l) => l.startsWith(id + ","));
check("export marks accept on 2.47 (no finals)", Boolean(row("2.47")?.includes(",accept,,,")));
check("export marks edit on 2.22 WITH finals", Boolean(row("2.22")?.includes(",edit,")) && Boolean(row("2.22")?.includes("नए वस्त्र ग्रहण करता है।")));
check("export marks reject on 2.13", Boolean(row("2.13")?.includes(",reject,")));
check("export writes ref_misaligned=true on 2.56", Boolean(row("2.56")?.trim().endsWith(",true")) && Boolean(row("2.47")?.trim().endsWith(",")));
check("export carries reviewer name", csv.includes("headless-test"));

// 4. apply against a COPY of public/data + a COPY of the review state
const tmp = mkdtempSync(join(tmpdir(), "rt-"));
const dataCopy = join(tmp, "data");
mkdirSync(dataCopy, { recursive: true });
for (const f of ["ch02.json"]) cpSync(join(root, "public", "data", f), join(dataCopy, f));
const stateCopy = join(tmp, "state.json");
cpSync(join(root, "content-review", "meanings", "state.json"), stateCopy);
const csvPath = join(tmp, "meanings-review.csv");
writeFileSync(csvPath, csv, "utf8");

const { execFileSync } = await import("node:child_process");
let applyOut = "";
try {
  applyOut = execFileSync("bun", ["scripts/apply-meaning-review.ts", `--csv=${csvPath}`, `--data=${dataCopy}`, `--state=${stateCopy}`, "--reviewer=headless-test"], { cwd: root, encoding: "utf8" });
  check("apply ran", true);
} catch (e) {
  check("apply ran", false, String(e));
}
console.log("  apply: " + (applyOut.trim().split("\n").pop() ?? ""));

const ch2 = JSON.parse(readFileSync(join(dataCopy, "ch02.json"), "utf8")) as { verses: Record<string, unknown>[] };
const v247 = ch2.verses.find((v) => v.id === "2.47") as Record<string, unknown>;
const v222 = ch2.verses.find((v) => v.id === "2.22") as Record<string, unknown>;
const v213 = ch2.verses.find((v) => v.id === "2.13") as Record<string, unknown>;
const v256 = ch2.verses.find((v) => v.id === "2.56") as Record<string, unknown>;
check("accept -> verified with generated text", v247["meaning_status"] === "verified" && v247["meaning_hi"] === "कर्म करो, फल की चिंता मत करो।");
check("edit -> verified with FINAL text (ref_misaligned edit ALLOWED)", v222["meaning_status"] === "verified" && v222["meaning_hi"] === "जैसे मनुष्य पुराने वस्त्र छोड़कर नए वस्त्र ग्रहण करता है।");
check("edit -> reviewed_by recorded", v222["meaning_reviewed_by"] === "headless-test");
check("reject -> untouched", v213["meaning_status"] === undefined && v213["meaning_hi"] === undefined);
check("ref_misaligned accept BLOCKED -> untouched", v256["meaning_status"] === undefined && v256["meaning_hi"] === undefined);
check("apply output reports the blocked row", applyOut.includes("blocked 1 accept row(s) with ref_misaligned") && applyOut.includes("BLOCKED 2.56"));
check("accept got IAST (deterministic)", typeof v247["translit_iast"] === "string" && String(v247["translit_iast"]).includes("karma"));
const tmpState = JSON.parse(readFileSync(stateCopy, "utf8")) as { verses: Record<string, { status?: string; reviewed_by?: string }> };
check("state copy synced (2.47 verified)", tmpState.verses["2.47"]?.status === "verified" && tmpState.verses["2.47"]?.reviewed_by === "headless-test");
check("state copy synced (2.13 untouched)", tmpState.verses["2.13"]?.status === "draft");
const realState = JSON.parse(readFileSync(join(root, "content-review", "meanings", "state.json"), "utf8")) as { verses: Record<string, { status?: string }> };
check("REAL state.json untouched by the test", realState.verses["2.47"]?.status !== "verified");

rmSync(tmp, { recursive: true, force: true });
console.log(`\nGATE: ${failures === 0 ? "PASS" : `FAIL (${failures})`}`);
if (failures > 0) process.exitCode = 1;
