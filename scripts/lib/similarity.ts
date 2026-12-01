/**
 * Similarity gate vs restricted translations (FIX PASS 2, Task 2, gate 1).
 *
 * IMPORTANT: this module is for the ORCHESTRATOR only. It loads the restricted
 * dataset translations from content-source/ and computes METRICS — the texts
 * themselves are never shown to the meaning generator.
 *
 * Thresholds (documented per work order):
 *  - flag if >= 7 consecutive identical normalized words with ANY restricted
 *    translation ("run"), or
 *  - flag if the word 4-gram Jaccard similarity >= 0.25 with ANY translation
 *    ("4gram").
 *
 * Normalization: lowercase, strip punctuation/diacritics/Devanagari matra
 * marks for Latin text; Devanagari and Latin are tokenized as-is on
 * whitespace — the gate compares same-script pairs primarily (hi vs hindi
 * translations, en vs english translations) and cross-script runs simply
 * never match, which is safe (a Hindi meaning cannot literally collide with
 * an English translation).
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "content-source");

export interface RestrictedTexts {
  /** verse id ("2.47") -> array of {translator, lang, text} */
  byVerse: Map<string, { translator: string; lang: string; text: string }[]>;
  translators: string[];
}

/** Load every translator's rendering of every verse (Ramsukhdas, Sivananda,
 *  Tejomayananda, Adidevananda, Gambhirananda, Sankaranarayan, Purohit Swami). */
export function loadRestrictedTexts(): RestrictedTexts {
  const verseSrc = JSON.parse(readFileSync(join(SRC, "verse.json"), "utf8")) as {
    chapter_number: number;
    verse_number: number;
  }[];
  // verse_id (1..701) -> "chapter.verse" in dataset order
  const globalOrder: string[] = verseSrc.map(
    (v) => `${v.chapter_number}.${v.verse_number}`
  );
  const translations = JSON.parse(
    readFileSync(join(SRC, "translation.json"), "utf8")
  ) as {
    authorName: string;
    lang: string;
    description: string;
    verse_id: number;
  }[];

  const byVerse = new Map<string, { translator: string; lang: string; text: string }[]>();
  const translators = new Set<string>();
  for (const tr of translations) {
    const id = globalOrder[tr.verse_id - 1];
    if (!id) continue;
    const list = byVerse.get(id) ?? [];
    list.push({ translator: tr.authorName, lang: tr.lang, text: tr.description });
    translators.add(tr.authorName);
    byVerse.set(id, list);
  }
  return { byVerse, translators: [...translators].sort() };
}

/** Lowercase, strip punctuation and common diacritics, split to words. */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** Longest run of consecutive identical words (a[k..k+L-1] == b[j..j+L-1]). */
export function longestIdenticalRun(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const key = (words: string[], i: number, len: number) =>
    words.slice(i, i + len).join("\u0000");
  const bIndex = new Map<string, number[]>();
  for (let j = 0; j < b.length; j++) {
    const list = bIndex.get(b[j]) ?? [];
    list.push(j);
    bIndex.set(b[j], list);
  }
  let best = 0;
  // dynamic programming on suffix matches
  const dp = new Map<string, number>();
  for (let i = a.length - 1; i >= 0; i--) {
    for (const j of bIndex.get(a[i]) ?? []) {
      const cur = (dp.get(`${i + 1}\u0001${j + 1}`) ?? 0) + 1;
      dp.set(`${i}\u0001${j}`, cur);
      if (cur > best) best = cur;
    }
  }
  return best;
}

function ngrams(words: string[], n: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) {
    out.add(words.slice(i, i + n).join("\u0000"));
  }
  return out;
}

/** Word 4-gram Jaccard similarity. */
export function fourGramJaccard(a: string[], b: string[]): number {
  const A = ngrams(a, 4);
  const B = ngrams(b, 4);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter += 1;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

export const RUN_THRESHOLD = 7;
export const JACCARD_THRESHOLD = 0.25;

export interface SimilarityVerdict {
  flagged: boolean;
  reasons: string[];
  bestTranslator: string | null;
  bestRun: number;
  bestJaccard: number;
}

/** Compare one generated meaning against every restricted rendering of the verse. */
export function checkSimilarity(
  verseId: string,
  meaning: string,
  lang: "hi" | "en",
  restricted: RestrictedTexts
): SimilarityVerdict {
  const mine = normalizeWords(meaning);
  const reasons: string[] = [];
  let bestTranslator: string | null = null;
  let bestRun = 0;
  let bestJaccard = 0;
  for (const r of restricted.byVerse.get(verseId) ?? []) {
    // compare in-script (hindi vs hindi, english vs english)
    const script = r.lang === "hindi" ? "hi" : "en";
    if (script !== lang) continue;
    const theirs = normalizeWords(r.text);
    const run = longestIdenticalRun(mine, theirs);
    const jac = fourGramJaccard(mine, theirs);
    if (run > bestRun) {
      bestRun = run;
      bestTranslator = r.translator;
    }
    if (jac > bestJaccard) {
      bestJaccard = jac;
      bestTranslator = r.translator;
    }
    if (run >= RUN_THRESHOLD) reasons.push(`run>=${RUN_THRESHOLD} with ${r.translator} (${run} words)`);
    if (jac >= JACCARD_THRESHOLD) reasons.push(`4gram-jaccard>=${JACCARD_THRESHOLD} with ${r.translator} (${jac.toFixed(2)})`);
  }
  return { flagged: reasons.length > 0, reasons, bestTranslator, bestRun, bestJaccard };
}
