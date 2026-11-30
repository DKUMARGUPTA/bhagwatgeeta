/**
 * Render helpers for verses with possibly-absent fields (ADDENDUM v2 §4d):
 * release data ships Sanskrit + transliteration + word meanings + app-original
 * blocks; translations may be absent, in which case the UI shows the neutral
 * "अर्थ जल्द जोड़ा जाएगा" note. Pure functions — unit-tested by
 * scripts/release-check.ts.
 */
import type { GitaVerse } from "./types";

/** Best available translation for the UI language, or null when absent. */
export function meaningText(verse: GitaVerse, lang: "hi" | "en"): string | null {
  const primary = lang === "en" ? verse.english : verse.hindi;
  const secondary = lang === "en" ? verse.hindi : verse.english;
  const text = primary?.trim() ? primary : secondary?.trim() ? secondary : null;
  return text && text.trim().length > 0 ? text : null;
}

export function hasTranslit(verse: GitaVerse): boolean {
  return Boolean(verse.translit && verse.translit.trim().length > 0);
}

export function hasWords(verse: GitaVerse): boolean {
  return Array.isArray(verse.words) && verse.words.length > 0;
}

export type SpeechOption = { id: "sa" | "hi" | "en"; available: boolean };

/** Which TTS options make sense for this verse. */
export function speechOptions(verse: GitaVerse): SpeechOption[] {
  return [
    { id: "sa", available: Boolean(verse.sanskrit?.trim()) },
    { id: "hi", available: Boolean(verse.hindi?.trim()) },
    { id: "en", available: Boolean(verse.english?.trim()) },
  ];
}

/** Share/copy payload built only from available fields. */
export function copyPayload(verse: GitaVerse, lang: "hi" | "en"): string {
  const parts: string[] = [verse.sanskrit];
  const meaning = meaningText(verse, lang);
  if (meaning) parts.push(meaning);
  return parts.filter(Boolean).join("\n\n");
}
