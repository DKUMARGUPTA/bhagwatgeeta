/**
 * Deterministic gates for the meaning pipeline v2 (FIX PASS 2.5, Task 2).
 *
 * 1. ANCHOR CHECK — every key_term gloss must be reflected in the meaning:
 *    each significant word of the hi gloss must stem-match a word of
 *    meaning_hi, same for en/meaning_en. Stem matching: prefix match with a
 *    minimum length (Hindi: 3 chars, English: 3 chars after stripping
 *    plural/verb endings), so "घर" matches "घरों", "take" matches "takes".
 *    A failed term flags "anchor:<sa>".
 *
 * 2. HINDI VOCABULARY CHECK — meaning_hi tokens missing from the reference
 *    vocabulary (restricted Hindi translations + app strings) flag
 *    "nonword?" with the token list. Analysis only; the vocabulary itself is
 *    never shipped (see lib/hinvocab.ts).
 *
 * Both gates are deterministic and produce review flags, not hard failures —
 * the reviewer decides.
 */
import { checkHindiVocabulary, buildHindiVocab } from "./hinvocab";

// ---------- stemming helpers ----------
const EN_STOP = new Set(["the", "a", "an", "of", "to", "in", "and", "or", "is", "are", "not", "for", "with", "on", "at", "by", "from", "that", "this", "it", "as", "be", "has", "have", "had", "do", "does", "your", "you", "their", "they", "his", "her", "its", "one", "who", "whom", "which", "what", "when", "should", "must", "can", "will", "shall", "may", "never", "only", "all"]);
const HI_STOP = new Set(["का", "की", "के", "को", "में", "से", "पर", "और", "या", "है", "हैं", "था", "थे", "थी", "ना", "ने", "कर", "करो", "हो", "होना", "नहीं", "भी", "यह", "वह", "जो", "कि", "तुम", "आप", "मैं", "एक", "ही", "तक", "साथ", "लिए", "रहो", "करें", "करना", "होता", "होती", "वाले", "वाला"]);

export function stemEn(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z\u00C0-\u024F]/g, "");
  if (w.length > 4 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 3 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s")) w = w.slice(0, -1);
  return w;
}

/** Prefix-stem match: shorter word is a prefix of the longer, min length 3. */
function stemMatch(a: string, b: string): boolean {
  const x = a.length <= b.length ? a : b;
  const y = a.length <= b.length ? b : a;
  return x.length >= 3 && y.startsWith(x);
}

function significantWords(gloss: string, lang: "hi" | "en"): string[] {
  const words = gloss
    .replace(/[।॥.,!?;:"'()\[\]{}—–\-/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.filter((w) => {
    if (lang === "hi") return /[\u0900-\u097F]/.test(w) && w.length >= 2 && !HI_STOP.has(w.replace(/[\u200B-\u200D]/g, ""));
    return /^[A-Za-z\u00C0-\u024F]+$/.test(w) && w.length >= 3 && !EN_STOP.has(w.toLowerCase());
  });
}

// ---------- anchor check ----------
export interface AnchorVerdict {
  pass: boolean;
  failedTerms: { sa: string; gloss: string; missing: string[]; lang: "hi" | "en" }[];
}

export function anchorCheck(
  keyTerms: { sa: string; hi: string; en: string }[],
  meaningHi: string,
  meaningEn: string
): AnchorVerdict {
  const failed: AnchorVerdict["failedTerms"] = [];
  const hiWords = meaningHi.split(/\s+/);
  const enWords = meaningEn.toLowerCase().split(/\s+/);

  for (const t of keyTerms) {
    for (const lang of ["hi", "en"] as const) {
      const gloss = lang === "hi" ? t.hi : t.en;
      const target = lang === "hi" ? hiWords : enWords;
      const missing: string[] = [];
      for (const w of significantWords(gloss, lang)) {
        const stem = lang === "en" ? stemEn(w) : w.replace(/[\u200B-\u200D]/g, "");
        const hit = target.some((tw) => {
          const clean = lang === "en" ? stemEn(tw) : tw.replace(/[।॥.,!?;:"'()\[\]{}—–\-]/g, "");
          return lang === "en" ? clean === stem || stemMatch(stem, clean) : stemMatch(stem, clean) || clean === stem;
        });
        if (!hit) missing.push(w);
      }
      if (missing.length > 0) failed.push({ sa: t.sa, gloss, missing, lang });
    }
  }
  return { pass: failed.length === 0, failedTerms: failed };
}

// ---------- vocabulary check ----------
export interface VocabGateResult {
  pass: boolean;
  unknown: string[];
  knownRatio: number;
}

/** words that are clearly proper nouns / IAST / numerals are exempt from the
 *  nonword flag — reviewers see them but they carry a "proper?" hint instead */
const PROPER_HINT_RE = /^[A-Z]/;

export function vocabGate(meaningHi: string, vocab?: Set<string>): VocabGateResult {
  const v = vocab ?? buildHindiVocab();
  const verdict = checkHindiVocabulary(meaningHi, v);
  return { pass: verdict.unknown.length === 0, unknown: verdict.unknown, knownRatio: verdict.knownRatio };
}

export { PROPER_HINT_RE };
