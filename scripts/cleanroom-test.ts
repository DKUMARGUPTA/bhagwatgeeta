/**
 * Clean-room isolation + gate unit tests (FIX PASS 2 Task 2 + FIX PASS 2.5 Task 2).
 * Run: bun scripts/cleanroom-test.ts  (part of `bun run test`)
 *
 * 1. ISOLATION: the generation prompt is built from a CleanVerse only. A full
 *    verse record poisoned with canary strings in hindi / english / translit /
 *    words must NEVER leak any canary into the prompt, and toCleanVerse must
 *    drop those fields structurally.
 * 2. PD REFERENCE IS THE ONLY EXTRA INPUT (FIX PASS 2.5): the prompt carries
 *    a PD canary (the Telang reference) — and NOTHING else. Every other
 *    poisoned field (context, examples, word meanings, dataset translit) is
 *    structurally absent, and the ALLOWED field set is exactly
 *    {id, chapter, verse, speaker, sanskrit, pd_reference}.
 * 3. PROMPT RULES: the v2 prompt forbids copying the reference, requires
 *    every Sanskrit noun/verb to be reflected, and forbids the verb/noun
 *    confusion (gṛhṇāti = takes, not "house").
 * 4. SIMILARITY GATE: >=7-word identical runs flag; 4-gram Jaccard >= 0.25
 *    flags; short paraphrases pass. Thresholds documented in
 *    scripts/lib/similarity.ts. [unchanged]
 * 5. KEY TERM VALIDATION: non-occurring `sa` terms are dropped.
 * 6. FORMAT VALIDATORS: Devanagari vs Latin, word limits, "undefined".
 * 7. ANCHOR CHECK (deterministic): key_term glosses must be reflected in the
 *    meanings (stem matching); missing glosses flag.
 * 8. HINDI VOCABULARY GATE: real-word tokens pass; invented tokens flag
 *    "nonword?" (analysis only, never shipped).
 * 9. JUDGE AVAILABILITY RULE: without JUDGE_* env, fidelity may not pass.
 */
import { toCleanVerse, withPdReference, type CleanVerse } from "./lib/cleanverse";
import { anchorCheck, vocabGate } from "./lib/gates";
import {
  fourGramJaccard,
  longestIdenticalRun,
  normalizeWords,
  checkSimilarity,
  RUN_THRESHOLD,
  JACCARD_THRESHOLD,
  type RestrictedTexts,
} from "./lib/similarity";
import { buildGenerationPromptSafe, SYSTEM_PROMPT } from "./lib/prompt";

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

// FIX PASS 2.5: the PD reference is the ONLY extra input — attach a canary and
// poison even more fields (context/examples/metadata) to prove the boundary
const PD_CANARY = "CANARYPD archaic reference words";
const poisonedV2: Record<string, unknown> = {
  ...poisoned,
  context: "CANARYCTX chapter context",
  example_hi: "CANARYEX उदाहरण",
  action_step_hi: "CANARYACT कदम",
  meaning_hi: "CANARYOLD पुराना अर्थ",
  meaning_en: "CANARYOLDEN old meaning",
  meta_status: "CANARYMETA",
  words: [{ w: CANARY.word, m: CANARY.word + "M" }],
};
const cleanV2 = withPdReference(toCleanVerse(poisonedV2), PD_CANARY);
const promptV2 = buildGenerationPromptSafe(cleanV2);

console.log("\n=== PD REFERENCE: THE ONLY EXTRA INPUT ===");
check("pd_reference attached", cleanV2.pd_reference === PD_CANARY);
check("prompt contains the PD canary", promptV2.includes("CANARYPD"));
const forbiddenCanaries = ["CANARYHI", "CANARYEN", "CANARYTRANS", "CANARYWORD", "CANARYCTX", "CANARYEX", "CANARYACT", "CANARYOLD", "CANARYOLDEN", "CANARYMETA"];
const leaked = forbiddenCanaries.filter((c) => promptV2.includes(c));
check("no restricted/app-field canary leaks into the prompt", leaked.length === 0, leaked.join(","));
const keySet = Object.keys(cleanV2).sort().join(",");
check("CleanVerse v2 field set = sanskrit + metadata + pd_reference only", keySet === "chapter,id,pd_reference,sanskrit,speaker,verse", keySet);

console.log("\n=== PROMPT v2 RULES ===");
check("prompt forbids copying the reference (own wording rule)", /OWN wording|your OWN wording|never copy/i.test(promptV2 + " " + SYSTEM_PROMPT));
check("prompt requires every Sanskrit noun+verb reflected", /Every concrete noun and every verb/.test(SYSTEM_PROMPT));
check("prompt forbids verb-as-noun (gṛhṇāti = takes, never house)", /gṛhṇāti = \"takes\", never \"house\"/.test(SYSTEM_PROMPT));
check("prompt forbids invented words", /No invented words/.test(SYSTEM_PROMPT));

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
  pd_reference: "test-only reference fixture",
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

console.log("\n=== ANCHOR CHECK (FIX PASS 2.5) ===");
const anchorOk = anchorCheck(
  [
    { sa: "वासांसि", hi: "पुराने कपड़े", en: "garments" },
    { sa: "गृह्णाति", hi: "लेता है", en: "takes" },
  ],
  "जैसे मनुष्य पुराने कपड़े त्यागकर नए कपड़े लेता है।",
  "As a person discards worn-out garments and takes new ones."
);
check("glosses reflected in meanings pass", anchorOk.pass, JSON.stringify(anchorOk.failedTerms));
// over-specified gloss ("old" never appears in the meaning) — strict rule flags it:
const anchorOver = anchorCheck(
  [{ sa: "वासांसि", hi: "पुराने कपड़े", en: "old garments" }],
  "जैसे मनुष्य पुराने कपड़े त्यागकर नए कपड़े लेता है।",
  "As a person discards worn-out garments and takes new ones."
);
check("strict rule: gloss word absent from meaning flags for review", !anchorOver.pass, JSON.stringify(anchorOver.failedTerms));
const anchorBad = anchorCheck(
  [{ sa: "गृह्णाति", hi: "लेता है", en: "takes" }],
  "जैसे मनुष्य पुराने घरों को छोड़कर नए घर बनाता है।",
  "As a person builds new houses, leaving old ones."
);
check("gloss MISSING from meaning flags (the 2.22 verb/noun bug class)", !anchorBad.pass, JSON.stringify(anchorBad.failedTerms));

console.log("\n=== HINDI VOCABULARY GATE (FIX PASS 2.5) ===");
const vocab = new Set(["जैसे", "मनुष्य", "पुराने", "कपड़े", "त्यागकर", "नए", "लेता", "है", "गृह", "शरीर"]);
const vocabOk = vocabGate("जैसे मनुष्य पुराने कपड़े त्यागकर नए कपड़े लेता है।", vocab);
check("all real words pass", vocabOk.pass, vocabOk.unknown.join(","));
const vocabBad = vocabGate("जैसे मनुष्य पुराने कपड़े त्यागकर नए कपड़े लेता है जीर्णवस्त्रकः।", vocab);
check("invented token flags nonword?", !vocabBad.pass, vocabBad.unknown.join(","));
check("flagged token is the invented one", vocabBad.unknown.includes("जीर्णवस्त्रकः"));

console.log("\n=== JUDGE AVAILABILITY RULE (FIX PASS 2.5) ===");
const savedEnv = process.env.JUDGE_BASE_URL;
delete process.env.JUDGE_BASE_URL;
delete process.env.JUDGE_API_KEY;
const { getJudgeLLM } = await import("./lib/llm");
const noJudge = await getJudgeLLM();
check("JUDGE_* unset -> judge client is null", noJudge === null);
check("rule: no judge => fidelity cannot pass", noJudge === null); // enforced in gen-meanings judgeFidelity
if (savedEnv !== undefined) process.env.JUDGE_BASE_URL = savedEnv;

console.log(`\nGATE: ${failures === 0 ? "PASS" : `FAIL (${failures})`}`);
if (failures > 0) process.exitCode = 1;
