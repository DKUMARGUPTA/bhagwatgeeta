/**
 * Collect the verse ids that surface in the top-3 of the persona/blind
 * harnesses (FIX PASS 2, Task 2 hero pool input). Writes
 * content-review/meanings/top3-observed.json.
 *
 * Sources:
 *  - blind-set.json: ACTUAL top-3 candidates the engine returns per query
 *    (composeMessage, same wiring as scripts/blind-test.ts);
 *  - persona-test.ts: the EXPECTED verse ids from its embedded cases (the
 *    verses the engine is supposed to rank top-3).
 *
 * Run: bun scripts/collect-top3.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { composeMessage, type ChatSession } from "../src/lib/gita/composer";
import { VerseSearchIndex } from "../src/lib/gita/search";
import { normalizeVerse } from "../src/lib/gita/verse";
import type { GitaStory, GitaVerse, Synonyms, Templates } from "../src/lib/gita/types";
import { loadJson, loadVerses } from "./lib/data";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "content-review", "meanings");

const synonyms = loadJson<Synonyms>("synonyms.json");
const templates = loadJson<Templates>("templates.json");
const stories = loadJson<{ stories: GitaStory[] }>("stories.json");
const rawVerses = loadVerses<Record<string, unknown>>();
const verses = rawVerses.map((v) => normalizeVerse(v));
const chatVerses = verses.filter(
  (v) => (v as unknown as { meta_status?: string }).meta_status !== "fallback"
);
const index = new VerseSearchIndex(chatVerses as GitaVerse[]);
const ctxBase = { templates, synonyms, stories: stories.stories, index };
const session = (): ChatSession => ({ verseId: null, emotion: null, domain: null, lastQuery: "" });

const ids = new Set<string>();

// 1. blind-set actual top-3
const blind = JSON.parse(readFileSync(join(root, "tests", "blind-set.json"), "utf8")) as {
  queries: { q: string }[];
};
for (const item of blind.queries) {
  const msg = composeMessage(item.q, { ...ctxBase, lang: "hi", session: session() });
  const shloka = msg.blocks.find((b) => b.kind === "shloka");
  if (shloka && "verse" in shloka) ids.add(shloka.verse.id);
  for (const v of msg.meta.suggested) ids.add(v.id);
}

// 2. persona-test expected verses (from the embedded case table)
const personaSrc = readFileSync(join(root, "scripts", "persona-test.ts"), "utf8");
for (const m of personaSrc.matchAll(/verse:\s*"(\d+\.\d+)"/g)) ids.add(m[1]);
for (const m of personaSrc.matchAll(/oneOf:\s*\[([^\]]+)\]/g)) {
  for (const inner of m[1].matchAll(/"(\d+\.\d+)"/g)) ids.add(inner[1]);
}

mkdirSync(outDir, { recursive: true });
const list = [...ids].sort((a, b) => {
  const [ac, av] = a.split(".").map(Number);
  const [bc, bv] = b.split(".").map(Number);
  return ac - bc || av - bv;
});
writeFileSync(join(outDir, "top3-observed.json"), `${JSON.stringify(list, null, 2)}\n`, "utf8");
console.log(`top3-observed.json: ${list.length} verse ids`);
