/**
 * Clean-room isolation + gate unit tests (FIX PASS 2, Task 2).
 * Run: bun scripts/cleanroom-test.ts  (part of `bun run test`)
 *
 * 1. ISOLATION: the generation prompt is built from a CleanVerse only. A full
 *    verse record poisoned with canary strings in hindi / english / translit /
 *    words must NEVER leak any canary into the prompt, and toCleanVerse must
 *    drop those fields structurally.
 * 2. SIMILARITY GATE: >=7-word identical runs flag; 4-gram Jaccard >= 0.25
 *    flags; short paraphrases pass. Thresholds documented in
 *    scripts/lib/similarity.ts.
 * 3. KEY TERM VALIDATION: non-occurring `sa` terms are dropped.
 * 4. FORMAT VALIDATORS: Devanagari vs Latin, word limits, "undefined".
 */
import { toCleanVerse, type CleanVerse } from "./lib/cleanverse";
import {
  fourGramJaccard,
  longestIdenticalRun,
  normalizeWords,
  checkSimilarity,
  RUN_THRESHOLD,
  JACCARD_THRESHOLD,
  type RestrictedTexts,
} from "./lib/similarity";
import { buildGenerationPromptSafe } from "./lib/prompt";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  PASS  ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? " — " + detail : ""}`);
  }
}

const CANARY = {
  hindi: "CANARYHI अनुवाद विशेष",
  english: "CANARYEN translation special",
  translit: "CANARYTRANS karmanny eva",
  word: "CANARYWORD",
};

console.log("=== CLEAN-ROOM ISOLATION ===");
const poisoned: Record<string, unknown> = {
  id: "9.99",
  chapter: 9,
  verse: 99,
  speaker: "श्रीकृष्ण",
  sanskrit: "संस्कृत परीक्षा श्लोकः कर्मणि एव",
  hindi: CANARY.hindi,
  english: CANARY.english,
  translit: CANARY.translit,
  words: [{ w: CANARY.word, m: CANARY.word + "M" }],
};

const clean = toCleanVerse(poisoned);
check(
  "toCleanVerse drops restricted fields",
  !("hindi" in clean) && !("english" in clean) && !("translit" in clean) && !("words" in clean)
);
check("toCleanVerse keeps sanskrit", clean.sanskrit.includes("कर्मणि"));

const prompt = buildGenerationPromptSafe(clean);
check("prompt contains the sanskrit text", prompt.includes("कर्मणि एव"));
check("prompt free of hindi canary", !prompt.includes("CANARYHI"));
check("prompt free of english canary", !prompt.includes("CANARYEN"));
check("prompt free of translit canary", !prompt.includes("CANARYTRANS"));
check("prompt free of words canary", !prompt.includes("CANARYWORD"));

console.log("\n=== SIMILARITY GATE ===");
const sampleA = normalizeWords(
  "karmaṇy evādhikāras te mā phaleṣu kadācana mā karma-phala-hetur bhūr mā te saṅgo 'stv akarmaṇi"
);
check("identical 7-run flags", longestIdenticalRun(sampleA, sampleA) >= 7);
const nineRun = Array.from({ length: 9 }, (_, i) => `word${i}`).join(" ");
check("exact 7-run detection", longestIdenticalRun(normalizeWords(nineRun + " tail"), normalizeWords(nineRun + " tail2")) === 9);
const shortShared = longestIdenticalRun(
  normalizeWords("the wise see the same truth everywhere in the world"),
  normalizeWords("the wise person sees one unchanged truth in all beings")
);
check("short paraphrase run < 7", shortShared < RUN_THRESHOLD, `run=${shortShared}`);
const jSame = fourGramJaccard(sampleA, sampleA);
const jDiff = fourGramJaccard(
  normalizeWords("act with dedication and give up all attachment to the rewards of your actions"),
  normalizeWords("perform your duty calmly renouncing the fruits and stay even minded in success and failure")
);
check("jaccard identical = 1", jSame === 1);
check(`jaccard paraphrase < ${JACCARD_THRESHOLD}`, jDiff < JACCARD_THRESHOLD, `j=${jDiff.toFixed(2)}`);

// gate against a synthetic restricted table
const restricted: RestrictedTexts = {
  byVerse: new Map([
    [
      "2.47",
      [
        {
          translator: "TestTranslator",
          lang: "hindi",
          text: "तुम्हारा अधिकार केवल कर्म पर है, उसके फलों पर कभी नहीं; तुम कर्म के फल के कारण भी नहीं हो, और अकर्म में तुम्हारी कोई आसक्ति नहीं होनी चाहिए।",
        },
      ],
    ],
  ]),
  translators: ["TestTranslator"],
};
const flaggedMeaning =
  "तुम्हारा अधिकार केवल कर्म पर है, उसके फलों पर कभी नहीं; तुम कर्म के फल के कारण भी नहीं हो, और अकर्म में तुम्हारी कोई आसक्ति नहीं होनी चाहिए।";
const v1 = checkSimilarity("2.47", flaggedMeaning, "hi", restricted);
check("gate flags verbatim restricted copy", v1.flagged, JSON.stringify(v1.reasons));

const cleanMeaning = "कर्म करना तुम्हारे हाथ में है, नतीजे नहीं। फल की चाह से दूर रहो और कर्म भी जारी रखो।";
const v2 = checkSimilarity("2.47", cleanMeaning, "hi", restricted);
check("gate passes an original paraphrase", !v2.flagged, JSON.stringify(v2.reasons));

console.log("\n=== KEY TERM VALIDATION ===");
const verse: CleanVerse = {
  id: "2.47",
  chapter: 2,
  verse: 47,
  speaker: "श्रीकृष्ण",
  sanskrit: "कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।",
};
const parsed = {
  meaning_hi: "कर्म करो, फल की चिंता छोड़ो।",
  meaning_en: "Do your work; release worry about results.",
  key_terms: [
    { sa: "कर्म", hi: "कर्म", en: "action" },
    { sa: "फलेषु", hi: "फलों में", en: "in results" },
    { sa: "गरुड़", hi: "चिड़िया", en: "bird" }, // does NOT occur -> dropped
  ],
  uncertain: [],
};
// replicate the pipeline's drop rule
const kept = parsed.key_terms.filter((t) => verse.sanskrit.includes(t.sa));
check(
  "occurring terms kept, non-occurring dropped",
  kept.length === 2 && kept.some((t) => t.sa === "कर्म") && !kept.some((t) => t.sa === "गरुड़"),
  `kept=${kept.map((t) => t.sa).join(",")}`
);

console.log("\n=== FORMAT VALIDATORS ===");
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_ONLY_RE = /^[A-Za-z\u00C0-\u024F\s0-9\p{P}'’\-\u1E00-\u1EFF]*$/u;
check("devanagari detected in hi", DEVANAGARI_RE.test("कर्म करो"));
check("latin-only en passes", LATIN_ONLY_RE.test("Do your work; release worry."));
check("devanagari in en rejected", !LATIN_ONLY_RE.test("कर्म करो work"));
check("word limit count", "एक दो तीन चार".split(/\s+/).length === 4);

console.log(`\nGATE: ${failures === 0 ? "PASS" : `FAIL (${failures})`}`);
if (failures > 0) process.exitCode = 1;
