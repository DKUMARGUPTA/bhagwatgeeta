/**
 * Render helpers for verses with possibly-absent fields (ADDENDUM v2 §4d):
 * release data ships Sanskrit + transliteration + word meanings + app-original
 * blocks; translations may be absent, in which case the UI shows the neutral
 * "अर्थ जल्द जोड़ा जाएगा" note. Pure functions — unit-tested by
 * scripts/release-check.ts.
 *
 * FIX PASS 2 Task 3: the Hindi/English toggle prefers the app-generated clean
 * meanings (meaning_hi / meaning_en); the dataset translations (hindi/english,
 * dev mode only) are the fallback. The meaning status drives the label:
 * draft  -> "सरल अर्थ (ऐप द्वारा तैयार · समीक्षा जारी)"
 * verified -> "सरल अर्थ (समीक्षित)"
 */
import { SITE_URL } from "./config";
import type { GitaVerse } from "./types";

export interface MeaningSource {
  text: string;
  lang: "hi" | "en";
  /** "app" = clean-room meaning_*, "dataset" = restricted hindi/english (dev only) */
  origin: "app" | "dataset";
}

export type SpeechOption = { id: "sa" | "hi" | "en"; available: boolean };

/** Best available meaning for the UI language, app-original first, or null. */
export function meaningText(verse: GitaVerse, lang: "hi" | "en"): string | null {
  return meaningSource(verse, lang)?.text ?? null;
}

export function meaningSource(verse: GitaVerse, lang: "hi" | "en"): MeaningSource | null {
  const appPrimary = lang === "en" ? verse.meaning_en : verse.meaning_hi;
  const appSecondary = lang === "en" ? verse.meaning_hi : verse.meaning_en;
  const datasetPrimary = lang === "en" ? verse.english : verse.hindi;
  const datasetSecondary = lang === "en" ? verse.hindi : verse.english;

  for (const [text, origin] of [
    [appPrimary?.trim(), "app"],
    [appSecondary?.trim(), "app"],
    [datasetPrimary?.trim(), "dataset"],
    [datasetSecondary?.trim(), "dataset"],
  ] as const) {
    if (text) return { text, lang: originTextLang(text), origin: origin as "app" | "dataset" };
  }
  return null;
}

function originTextLang(text: string): "hi" | "en" {
  // quick script check so a cross-language fallback is labelled correctly
  return /[\u0900-\u097F]/.test(text) ? "hi" : "en";
}

export function hasTranslit(verse: GitaVerse): boolean {
  return Boolean(verse.translit && verse.translit.trim().length > 0);
}

/** Display transliteration: dataset romanization, app IAST as fallback. */
export function displayTranslit(verse: GitaVerse): string | null {
  if (verse.translit?.trim()) return verse.translit;
  if (verse.translit_iast?.trim()) return verse.translit_iast;
  return null;
}

export function hasWords(verse: GitaVerse): boolean {
  return Array.isArray(verse.words) && verse.words.length > 0;
}

export function hasKeyTerms(verse: GitaVerse): boolean {
  return Array.isArray(verse.key_terms) && verse.key_terms.length > 0;
}

/**
 * Which TTS options make sense for this verse. Sanskrit always when present;
 * Hindi/English now also available when the app-generated meanings exist.
 */
export function speechOptions(verse: GitaVerse): SpeechOption[] {
  return [
    { id: "sa", available: Boolean(verse.sanskrit?.trim()) },
    {
      id: "hi",
      available: Boolean(verse.hindi?.trim() || verse.meaning_hi?.trim()),
    },
    {
      id: "en",
      available: Boolean(verse.english?.trim() || verse.meaning_en?.trim()),
    },
  ];
}

/** Text spoken for a language: app meaning first, dataset translation second. */
export function speechText(verse: GitaVerse, lang: "hi" | "en"): string | null {
  const app = lang === "en" ? verse.meaning_en : verse.meaning_hi;
  const dataset = lang === "en" ? verse.english : verse.hindi;
  return app?.trim() ? app : dataset?.trim() ? dataset : null;
}

/**
 * Narration text (the "उदाहरण व आज का कदम" listen option): the app-prepared
 * example + action step, both present for all 701 verses in release data.
 * Pre-generated narration audio (public/audio/hi|en/*.m4a) is built from this
 * exact composition, so label and content always match.
 */
export function narrationText(verse: GitaVerse, lang: "hi" | "en"): string | null {
  const example = (lang === "en" ? verse.example_en : verse.example_hi)?.trim();
  const step = (lang === "en" ? verse.action_step_en : verse.action_step_hi)?.trim();
  const parts: string[] = [];
  if (example) parts.push(`${lang === "en" ? "In today's life: " : "आज के जीवन में: "}${example}`);
  if (step) parts.push(`${lang === "en" ? "One small step for today: " : "आज के लिए एक छोटा कदम: "}${step}`);
  if (parts.length === 0) return null;
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function narrationAvailable(verse: GitaVerse, lang: "hi" | "en"): boolean {
  return narrationText(verse, lang) !== null;
}

/** Share/copy payload built only from available fields. */
export function copyPayload(verse: GitaVerse, lang: "hi" | "en"): string {
  const parts: string[] = [verse.sanskrit];
  const meaning = meaningText(verse, lang);
  if (meaning) parts.push(meaning);
  return parts.filter(Boolean).join("\n\n");
}

/**
 * Deep link for a verse: opens the app directly at this verse's sheet
 * (DeepLinkHandler reads ?verse=ch.v). Uses the runtime origin so preview
 * deployments share correctly too.
 */
export function verseShareUrl(verseId: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL;
  return `${origin}/?verse=${encodeURIComponent(verseId)}`;
}

/** Label for the meaning block (FIX PASS 2 Task 3). */
export function meaningStatusLabel(verse: GitaVerse, lang: "hi" | "en"): string {
  if (verse.meaning_status === "verified") {
    return lang === "hi" ? "सरल अर्थ (समीक्षित)" : "Simple meaning (reviewed)";
  }
  return lang === "hi"
    ? "सरल अर्थ (ऐप द्वारा तैयार · समीक्षा जारी)"
    : "Simple meaning (app-prepared · under review)";
}
