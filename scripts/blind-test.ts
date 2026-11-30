/**
 * Blind-set evaluation — permanent regression harness.
 * Run: bun scripts/blind-test.ts  (npm: test:blind)
 *
 * tests/blind-set.json holds 50 Hinglish queries whose expected answers were
 * written from the content data (life_situations/themes), not from engine
 * output. Reports top-1 / top-3 hit rate, greeting-swallow count and block
 * guards (no empty text, no literal "undefined").
 */
import { existsSync, readFileSync } from "node:fs";
import { composeMessage, type ChatSession } from "../src/lib/gita/composer";
import { VerseSearchIndex } from "../src/lib/gita/search";
import { isPureGreeting } from "../src/lib/gita/nlu";
import { normalizeVerse } from "../src/lib/gita/verse";
import { normalizeText } from "../src/lib/gita/text";
import type { GitaStory, GitaVerse, Synonyms, Templates } from "../src/lib/gita/types";

import synonyms from "../public/data/synonyms.json";
import templates from "../public/data/templates.json";
import stories from "../public/data/stories.json";

const verses: GitaVerse[] = [];
for (let c = 1; c <= 18; c++) {
  const p = `../public/data/ch${String(c).padStart(2, "0")}.json`;
  if (!existsSync(new URL(p, import.meta.url))) continue;
  const ch = JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as { verses: GitaVerse[] };
  verses.push(...ch.verses.map((v) => normalizeVerse(v as unknown as Record<string, unknown>)));
}

// Chat index excludes fallback verses once meta_status exists (ADDENDUM v2 §3);
// verses without meta_status (pre-fix data) all count as non-fallback here.
const chatVerses = verses.filter(
  (v) => (v as unknown as { meta_status?: string }).meta_status !== "fallback"
);
const index = new VerseSearchIndex(chatVerses);
const ctxBase = {
  templates: templates as unknown as Templates,
  synonyms: synonyms as unknown as Synonyms,
  stories: (stories as { stories: GitaStory[] }).stories,
  index,
};

function sessionFor(): ChatSession {
  return { verseId: null, emotion: null, domain: null, lastQuery: "" };
}

interface BlindQuery {
  q: string;
  expect: { verse?: string; oneOf?: string[] };
}

const set = JSON.parse(readFileSync(new URL("../tests/blind-set.json", import.meta.url), "utf8")) as {
  queries: BlindQuery[];
};

/** Extract candidate verse ids in answer order: top verse, then suggestions. */
function candidates(msg: ReturnType<typeof composeMessage>): string[] {
  const ids: string[] = [];
  const shloka = msg.blocks.find((b) => b.kind === "shloka");
  if (shloka && "verse" in shloka) ids.push(shloka.verse.id);
  for (const v of msg.meta.suggested ?? []) ids.push(v.id);
  return ids.slice(0, 3);
}

/** Guard: no empty text fields, no literal "undefined" anywhere in blocks. */
function guardViolations(msg: ReturnType<typeof composeMessage>): string[] {
  const bad: string[] = [];
  const check = (label: string, value: unknown) => {
    if (value === undefined || value === null) {
      bad.push(`${label}=<missing>`);
      return;
    }
    const s = String(value);
    if (s.trim() === "") bad.push(`${label}=<empty>`);
    else if (s.includes("undefined")) bad.push(`${label}=<literal undefined>`);
  };
  msg.blocks.forEach((b, i) => {
    const rec = b as unknown as Record<string, unknown>;
    for (const key of ["text", "title", "setting", "care"]) {
      if (Object.prototype.hasOwnProperty.call(rec, key)) check(`block[${i}].${b.kind}.${key}`, rec[key]);
    }
  });
  return bad;
}

let top1 = 0;
let top3 = 0;
let swallowed = 0;
let guardBad = 0;
let clarify = 0;
const failures: string[] = [];
const guardDetail: string[] = [];

for (const item of set.queries) {
  const msg = composeMessage(item.q, { ...ctxBase, lang: "hi", session: sessionFor() });
  const cands = candidates(msg);
  const expected = item.expect.verse ? [item.expect.verse] : item.expect.oneOf ?? [];
  const hit1 = expected.length > 0 && cands.length > 0 && expected.includes(cands[0]);
  const hit3 = expected.some((e) => cands.slice(0, 3).includes(e));
  // greeting-swallow = engine answered as greeting on a NON-greeting message
  const greeting = msg.meta.intent === "greeting" && !isPureGreeting(normalizeText(item.q));
  if (greeting) swallowed += 1;
  if (hit1) top1 += 1;
  if (hit3) top3 += 1;
  if (msg.blocks.some((b) => b.kind === "clarify" || b.kind === "no_match")) clarify += 1;
  const gv = guardViolations(msg);
  if (gv.length > 0) {
    guardBad += 1;
    guardDetail.push(`"${item.q}" -> ${gv.join(", ")}`);
  }
  const ok = hit3 && !greeting;
  if (!ok) {
    failures.push(
      `"${item.q}" -> got [${cands.join(", ") || msg.blocks.map((b) => b.kind).join(",")}] expected [${expected.join("/")}]${greeting ? " GREETING-SWALLOWED" : ""}`
    );
  }
  console.log(`  ${ok ? "PASS" : "MISS"}  "${item.q}"  ->  ${cands.join(", ") || msg.blocks.map((b) => b.kind).join(",")}`);
}

// greeting-swallow on the benign set (emphatic-hi particles live there)
const benignPath = new URL("../tests/benign-set.json", import.meta.url);
if (existsSync(benignPath)) {
  const benign = JSON.parse(readFileSync(benignPath, "utf8")) as { cases: { q: string; bucket: string }[] };
  for (const c of benign.cases) {
    const msg = composeMessage(c.q, { ...ctxBase, lang: "hi", session: sessionFor() });
    if (msg.meta.intent === "greeting" && !isPureGreeting(normalizeText(c.q))) {
      swallowed += 1;
      console.log(`  SWALLOW (benign/${c.bucket})  "${c.q}"`);
    }
  }
}

console.log(`\n=== SUMMARY ===`);
console.log(`  top-1: ${top1}/${set.queries.length} = ${((top1 / set.queries.length) * 100).toFixed(0)}%`);
console.log(`  top-3: ${top3}/${set.queries.length} = ${((top3 / set.queries.length) * 100).toFixed(0)}%`);
console.log(`  greeting-swallow: ${swallowed}`);
console.log(`  clarify/no-match: ${clarify}`);
console.log(`  block-guard violations: ${guardBad}/${set.queries.length}`);
if (guardDetail.length) {
  console.log("  Guards:");
  for (const g of guardDetail.slice(0, 10)) console.log("    - " + g);
}
if (failures.length) {
  console.log("\n  Misses:");
  for (const f of failures) console.log("    - " + f);
}
if (guardBad > 0 || swallowed > 0) process.exitCode = 1;
