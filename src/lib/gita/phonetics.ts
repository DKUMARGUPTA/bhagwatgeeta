/**
 * Phonetic skeleton — ONE normal form shared by Roman and Devanagari input.
 *
 * Used by the crisis detector so that every way of typing a word collapses to
 * the same consonant skeleton:
 *   - inherent 'a' and matras disappear with the vowels, and the y-glide folds
 *     with them (roman "liye" == Devanagari "लिए" → "lie"),
 *   - vowel length folds (ā→a, ī→i, …),
 *   - chandrabindu/anusvara folds to "n" (handled by normalizeText), nukta folds,
 *   - aspirates fold (kh→k, gh→g, ch→c, …),
 *   - doubled letters collapse,
 *   - trailing nasals trim (marna / marana / marnaa all end as "mr").
 *
 * Skeletons are computed per token; a phrase skeleton is the concatenation of
 * its token skeletons. Matching happens on token windows, never on substrings,
 * so unrelated words cannot collide inside a longer phrase.
 */
import { normalizeText, tokenize } from "./text";

const NUKTA_FOLDS: Array<[RegExp, string]> = [
  [/z/g, "j"],
  [/q/g, "k"],
  [/f/g, "p"],
  [/w/g, "v"],
];

const ASPIRATE_FOLDS: Array<[RegExp, string]> = [
  [/chh/g, "c"],
  [/kh/g, "k"],
  [/gh/g, "g"],
  [/ch/g, "c"],
  [/jh/g, "j"],
  [/th/g, "t"],
  [/dh/g, "d"],
  [/ph/g, "p"],
  [/bh/g, "b"],
  [/sh/g, "s"],
];

function rawSkeleton(word: string): string {
  let s = normalizeText(word);
  if (!s) return "";
  for (const [pattern, to] of NUKTA_FOLDS) s = s.replace(pattern, to);
  for (const [pattern, to] of ASPIRATE_FOLDS) s = s.replace(pattern, to);
  // Word-final "m" is the anusvara/chandrabindu artifact ("hum", "nahim") —
  // drop it. "oon"/"un" endings fold so "hoon"/"hun"/"hum" all become "h".
  // Meaningful word-final "n" ("man", "rakhna") is KEPT — it only disappears
  // when followed by a vowel in the roman spelling anyway.
  s = s.replace(/m$/, "");
  s = s.replace(/([ou])n$/, "$1");
  s = s.replace(/[aeiouy]/g, "");
  // Medial m/n unify so Devanagari anusvara ("phāṃsī" -> "phamsi") and roman
  // "fansi" collapse alike. Folding happens ONLY here — the global normalizer
  // used by BM25 and NLU keeps its original behaviour.
  s = s.replace(/[mn]/g, "n");
  s = s.replace(/(.)\1+/g, "$1");
  return s;
}

/** Skeleton of a single word. */
export function tokenSkeleton(word: string): string {
  return rawSkeleton(word);
}

/** Skeleton of a phrase: concatenation of its token skeletons. */
export function phraseSkeleton(text: string): string {
  return tokenize(normalizeText(text))
    .map(rawSkeleton)
    .filter((s) => s.length > 0)
    .join("");
}

/** Alias kept for readability at call sites. */
export function phoneticSkeleton(text: string): string {
  return phraseSkeleton(text);
}

/**
 * Skeletons for each token of an utterance, ALIGNED with tokenize() output
 * (tokens whose skeleton is empty keep an empty slot so windows stay aligned).
 */
export function tokenSkeletons(text: string): string[] {
  return tokenize(normalizeText(text)).map(rawSkeleton);
}
