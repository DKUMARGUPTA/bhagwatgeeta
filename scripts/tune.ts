import { understand } from "../src/lib/gita/nlu";
import { VerseSearchIndex } from "../src/lib/gita/search";
import type { GitaVerse, Synonyms } from "../src/lib/gita/types";

import synonyms from "../public/data/synonyms.json";
import ch02 from "../public/data/ch02.json";
import ch03 from "../public/data/ch03.json";
import ch04 from "../public/data/ch04.json";
import ch06 from "../public/data/ch06.json";
import ch09 from "../public/data/ch09.json";
import ch11 from "../public/data/ch11.json";
import ch18 from "../public/data/ch18.json";

const verses: GitaVerse[] = [
  ...(ch02.verses as unknown as GitaVerse[]),
  ...(ch03.verses as unknown as GitaVerse[]),
  ...(ch04.verses as unknown as GitaVerse[]),
  ...(ch06.verses as unknown as GitaVerse[]),
  ...(ch09.verses as unknown as GitaVerse[]),
  ...(ch11.verses as unknown as GitaVerse[]),
  ...(ch18.verses as unknown as GitaVerse[]),
];

const syn = synonyms as unknown as Synonyms;
const index = new VerseSearchIndex(verses);

const queries = process.argv.slice(2);
const list = queries.length > 0 ? queries : [
  "परीक्षा का डर सता रहा है, रात को नींद नहीं आती",
  "gussa control nahi ho raha",
  "kisi ka death ho gaya",
  "naukri chhodni chahiye kya",
  "result ka tension hai",
  "akelapan feel ho raha hai",
  "sabse compare ho raha hoon",
  "padhai me mann nahi lagta",
  "papa nahi rahe",
  "kya karu samajh nahi aa raha",
];

for (const q of list) {
  const nlu = understand(q, syn);
  console.log("\n=== " + q);
  console.log(
    `intent=${nlu.intent} emotion=${nlu.emotion}(${nlu.emotionScore.toFixed(2)}) domain=${nlu.domain}(${nlu.domainScore.toFixed(2)}) conf=${nlu.confidence.toFixed(2)} low=${nlu.lowConfidence}`
  );
  console.log("expanded:", nlu.topicTokens.slice(0, 10).join(", "), "| emo:", nlu.emotionTokens.slice(0, 6).join(", "));
  const results = index.search(nlu.tokens.join(" "), {
    emotion: nlu.emotion,
    domain: nlu.domain,
    limit: 5,
    extraTokens: nlu.topicTokens,
    emotionTokens: nlu.emotionTokens,
  });
  for (const r of results) {
    console.log(
      `  ${r.verse.id.padEnd(6)} score=${r.score.toFixed(2)} adj=${r.adjustedScore.toFixed(2)} matched=[${r.matched.slice(0, 6).join(",")}]`
    );
  }
}
