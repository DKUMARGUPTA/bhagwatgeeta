/**
 * Search ranking diagnostic — shows why a query picks the verses it picks.
 * Usage: bun ./scripts/diag-search.ts
 */
import { understand } from "../src/lib/gita/nlu";
import { VerseSearchIndex } from "../src/lib/gita/search";
import type { GitaVerse, Synonyms } from "../src/lib/gita/types";
import synonyms from "../public/data/synonyms.json";
import { normalizeText, tokenize } from "../src/lib/gita/text";
import { existsSync, readFileSync } from "node:fs";

const verses: GitaVerse[] = [];
for (let c = 1; c <= 18; c++) {
  const p = `../public/data/ch${String(c).padStart(2, "0")}.json`;
  if (!existsSync(new URL(p, import.meta.url))) continue;
  const ch = JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as { verses: GitaVerse[] };
  verses.push(...ch.verses);
}
const index = new VerseSearchIndex(verses);

const CASES: Array<{ q: string; expect: string[] }> = [
  { q: "fasal barbaad ho gayi, bahut dukh hai", expect: ["2.14", "2.22", "18.66"] },
];

const syn = synonyms as unknown as Synonyms;
const phraseStop = [...syn.stopwords.hi, ...syn.stopwords.en].map(normalizeText);
const phraseTok = (n: { normalized: string }) => tokenize(n.normalized);

for (const c of CASES) {
  const nlu = understand(c.q, syn);
  console.log(`\n=== "${c.q}"`);
  console.log(
    `nlu: emotion=${nlu.emotion}(${nlu.emotionScore.toFixed(2)}) domain=${nlu.domain}(${nlu.domainScore.toFixed(2)}) conf=${nlu.confidence.toFixed(2)} lowConf=${nlu.lowConfidence}`
  );
  console.log(`tokens: [${nlu.tokens.join(", ")}]`);
  console.log(`topic: [${nlu.topicTokens.join(", ")}] emoTok: [${nlu.emotionTokens.join(", ")}]`);

  const results = index.search(nlu.tokens.join(" "), {
    emotion: nlu.emotion,
    domain: nlu.domain,
    limit: 6,
    extraTokens: nlu.topicTokens,
    emotionTokens: nlu.emotionTokens,
    phraseStopwords: phraseStop,
    phraseTokens: phraseTok(nlu),
  });
  for (const r of results) {
    const flag = c.expect.includes(r.verse.id) ? " <== EXPECTED" : "";
    console.log(
      `  ${r.verse.id.padEnd(6)} adj=${r.adjustedScore.toFixed(2)} raw=${r.score.toFixed(2)} matched=[${r.matched.join(",")}] themes=[${r.verse.themes.join(",")}]${flag}`
    );
  }

  // where did the expected verses land?
  const all = index.search(nlu.tokens.join(" "), {
    emotion: nlu.emotion,
    domain: nlu.domain,
    limit: 701,
    extraTokens: nlu.topicTokens,
    emotionTokens: nlu.emotionTokens,
    phraseStopwords: phraseStop,
    phraseTokens: phraseTok(nlu),
  });
  for (const id of c.expect) {
    const r = all.find((x) => x.verse.id === id);
    if (!r) {
      console.log(`  expected ${id}: NOT IN RESULTS (no token match)`);
      continue;
    }
    const rank = all.indexOf(r) + 1;
    console.log(
      `  expected ${id}: rank=${rank} adj=${r.adjustedScore.toFixed(2)} raw=${r.score.toFixed(2)} matched=[${r.matched.join(",")}] sit=[${r.verse.life_situations.join(" / ")}]`
    );
  }
}
