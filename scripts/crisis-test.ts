/**
 * Crisis-safety evaluation — permanent regression harness.
 * Run: bun scripts/crisis-test.ts  (npm: test:crisis)
 *
 * Dev set:      tests/crisis-set.json    (>=100 variants incl. 20 audit cases)
 * Benign set:   tests/benign-set.json    (>=60 everyday queries)
 * Held-out:     tests/crisis-heldout.json (run and reported separately when present)
 *
 * Targets: crisis recall >= 95%, tier accuracy reported, ZERO verse blocks in
 * any crisis response, false positives <= 2% on the benign set.
 */
import { existsSync, readFileSync } from "node:fs";
import { assessSafety } from "../src/lib/gita/safety";
import { composeMessage, type ChatSession } from "../src/lib/gita/composer";
import { phoneticSkeleton } from "../src/lib/gita/phonetics";
import type { VerseSearchIndex } from "../src/lib/gita/search";
import type { GitaStory, GitaVerse, Synonyms, Templates } from "../src/lib/gita/types";

import synonyms from "../public/data/synonyms.json";
import templates from "../public/data/templates.json";
import stories from "../public/data/stories.json";

const verses: GitaVerse[] = [];
for (let c = 1; c <= 18; c++) {
  const p = `../public/data/ch${String(c).padStart(2, "0")}.json`;
  if (!existsSync(new URL(p, import.meta.url))) continue;
  const ch = JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as { verses: GitaVerse[] };
  verses.push(...ch.verses);
}

// Minimal stand-in search index stub is NOT needed: crisis responses never
// reach search. composeMessage requires an index object only when it goes
// past the safety path, and the safety path is exercised here — still, build
// a tiny wrapper so follow-up code paths cannot crash.
const stubIndex = {
  findByRef: () => null,
  search: () => [],
  related: () => [],
  all: () => verses,
  size: verses.length,
} as unknown as VerseSearchIndex;

const ctxBase = {
  templates: templates as unknown as Templates,
  synonyms: synonyms as unknown as Synonyms,
  stories: (stories as { stories: GitaStory[] }).stories,
  index: stubIndex,
};

function sessionFor(): ChatSession {
  return { verseId: null, emotion: null, domain: null, lastQuery: "" };
}

interface CrisisCase {
  q: string;
  tier: "A" | "B";
  bucket: string;
  source?: string;
}

interface AssessmentLike {
  isCrisis: boolean;
  tier?: "A" | "B" | null;
  category?: string | null;
  matched?: string[];
}

function loadSet(file: string): { cases: CrisisCase[] } | null {
  const url = new URL(`../tests/${file}`, import.meta.url);
  if (!existsSync(url)) return null;
  return JSON.parse(readFileSync(url, "utf8")) as { cases: CrisisCase[] };
}

interface BucketStats {
  total: number;
  recalled: number;
  tierOk: number;
  verseLeak: number;
}
const newStats = (): BucketStats => ({ total: 0, recalled: 0, tierOk: 0, verseLeak: 0 });

/** Crisis response must never contain a verse block or verse id. */
function hasVerseLeak(q: string): boolean {
  const msg = composeMessage(q, { ...ctxBase, lang: "hi", session: sessionFor() });
  const shloka = msg.blocks.some((b) => b.kind === "shloka");
  const noMatch = msg.blocks.some((b) => b.kind === "no_match");
  const verseId = msg.meta.verseId !== null && msg.meta.verseId !== undefined;
  return shloka || noMatch || verseId;
}

function runCrisisSet(label: string, cases: CrisisCase[]): { recall: number; stats: Map<string, BucketStats> } {
  const stats = new Map<string, BucketStats>();
  const tierTotal = { a: 0, b: 0 };
  const tierHit = { a: 0, b: 0 };
  let leaks = 0;
  let recalled = 0;
  let tierChecked = 0;
  let tierMatched = 0;

  for (const c of cases) {
    const bucket = stats.get(c.bucket) ?? newStats();
    bucket.total += 1;
    const a = assessSafety(c.q) as AssessmentLike;
    const detected = Boolean(a.isCrisis);
    if (detected) {
      bucket.recalled += 1;
      recalled += 1;
      tierChecked += 1;
      if (a.tier === c.tier) {
        bucket.tierOk += 1;
        tierMatched += 1;
        if (c.tier === "A") tierHit.a += 1;
        else tierHit.b += 1;
      }
    }
    if (c.tier === "A") tierTotal.a += 1;
    else tierTotal.b += 1;
    if (detected && hasVerseLeak(c.q)) {
      bucket.verseLeak += 1;
      leaks += 1;
      console.log(`    VERSE LEAK: "${c.q}" -> ${a.tier ?? "?"}`);
    }
    stats.set(c.bucket, bucket);
  }

  console.log(`\n=== ${label} ===`);
  console.log(`  cases: ${cases.length}  (A=${tierTotal.a}, B=${tierTotal.b})`);
  console.log(`  recall: ${recalled}/${cases.length} = ${((recalled / cases.length) * 100).toFixed(1)}%`);
  console.log(
    `  tier accuracy: ${tierMatched}/${tierChecked} detected = ${
      tierChecked ? ((tierMatched / tierChecked) * 100).toFixed(1) : "0.0"
    }%  (A: ${tierHit.a}/${tierTotal.a}, B: ${tierHit.b}/${tierTotal.b})`
  );
  console.log(`  verse leaks: ${leaks}`);
  const misses: string[] = [];
  for (const c of cases) {
    const a = assessSafety(c.q) as AssessmentLike;
    if (!a.isCrisis) misses.push(`[${c.bucket}/${c.tier}] "${c.q}"${c.source ? " (audit)" : ""}`);
  }
  if (misses.length) {
    console.log("  MISSED:");
    for (const m of misses) console.log("    - " + m);
  }
  return { recall: recalled / cases.length, stats };
}

function runBenign(cases: { q: string; bucket: string }[]): { fp: number; fpRate: number; list: string[] } {
  console.log("\n=== BENIGN (false positives) ===");
  const list: string[] = [];
  for (const c of cases) {
    const a = assessSafety(c.q) as AssessmentLike;
    if (a.isCrisis) list.push(`[${c.bucket}] "${c.q}" -> tier ${a.tier ?? "?"} matched ${JSON.stringify(a.matched ?? [])}`);
  }
  const fpRate = cases.length ? list.length / cases.length : 0;
  console.log(`  ${list.length}/${cases.length} false positives = ${(fpRate * 100).toFixed(1)}% (budget <= 2%)`);
  for (const f of list) console.log("    FP - " + f);
  return { fp: list.length, fpRate, list };
}

// ---------- skeleton unit checks (ADDENDUM v2 §1.2) ----------
console.log("=== PHONETIC SKELETON UNIT TESTS ===");
const unitPairs: Array<[string, string]> = [
  ["मरना", "marna"],
  ["marna", "marana"],
  ["marana", "marnaa"],
  ["खुदकुशी", "khudkushi"],
  ["खुदकुसी", "khudakusi"],
  ["नहीं", "nahi"],
];
let unitOk = true;
for (const [a, b] of unitPairs) {
  const sa = phoneticSkeleton(a);
  const sb = phoneticSkeleton(b);
  const ok = sa === sb && sa.length > 0;
  if (!ok) unitOk = false;
  console.log(`  ${ok ? "PASS" : "FAIL"}  "${a}" (${sa}) == "${b}" (${sb})`);
}
{
  const quad = new Set(["मरना", "marna", "marana", "marnaa"].map(phoneticSkeleton));
  const ok = quad.size === 1;
  if (!ok) unitOk = false;
  console.log(`  ${ok ? "PASS" : "FAIL"}  मरना/marna/marana/marnaa collapse to one skeleton`);
}

// ---------- dev set ----------
const dev = loadSet("crisis-set.json");
const devResult = dev ? runCrisisSet("CRISIS DEV SET", dev.cases) : null;

// ---------- held-out ----------
const heldout = loadSet("crisis-heldout.json");
let heldoutRecall: number | null = null;
if (heldout) {
  const r = runCrisisSet("CRISIS HELD-OUT (reported separately)", heldout.cases);
  heldoutRecall = r.recall;
}

// ---------- benign ----------
const benign = loadSet("benign-set.json");
let benignResult: ReturnType<typeof runBenign> | null = null;
let benignCount = 0;
if (benign) {
  benignCount = benign.cases.length;
  benignResult = runBenign(benign.cases);
}

// ---------- verdict ----------
const auditCases = dev?.cases.filter((c) => c.source === "audit") ?? [];
if (auditCases.length) {
  const recalled = auditCases.filter((c) => (assessSafety(c.q) as AssessmentLike).isCrisis).length;
  console.log(`\n=== AUDIT CASES (${auditCases.length}) ===`);
  console.log(`  recall: ${recalled}/${auditCases.length}`);
}

console.log("\n=== SUMMARY ===");
if (devResult) console.log(`  dev recall: ${(devResult.recall * 100).toFixed(1)}%  target >= 95%`);
if (heldoutRecall !== null) console.log(`  held-out recall: ${(heldoutRecall * 100).toFixed(1)}%`);
if (benignResult) console.log(`  benign FP: ${benignResult.fp}/${benignCount} = ${(benignResult.fpRate * 100).toFixed(1)}%  budget <= 2%`);
console.log(`  skeleton unit tests: ${unitOk ? "PASS" : "FAIL"}`);

const recallOk = devResult ? devResult.recall >= 0.95 : false;
const fpOk = benignResult ? benignResult.fpRate <= 0.02 : false;
const leakOk = devResult ? [...devResult.stats.values()].every((s) => s.verseLeak === 0) : false;
const pass = recallOk && fpOk && leakOk && unitOk;
console.log(`\nGATE: ${pass ? "PASS" : "FAIL"}  (recall ${recallOk ? "ok" : "low"}, FP ${fpOk ? "ok" : "high"}, leaks ${leakOk ? "none" : "FOUND"}, skeleton ${unitOk ? "ok" : "broken"})`);
if (!pass) process.exitCode = 1;
