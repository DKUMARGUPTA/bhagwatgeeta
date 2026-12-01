/**
 * The clean-room generation prompt v2 (FIX PASS 2.5, Task 2).
 *
 * Shared by scripts/gen-meanings.ts and scripts/cleanroom-test.ts so the
 * tested prompt IS the production prompt. Takes ONLY a CleanVerse — restricted
 * fields are structurally impossible to include (see lib/cleanverse.ts).
 * The PD reference (Telang 1882) is grounding; the output must be the model's
 * own plain-language wording, never copied phrasing.
 */
import type { CleanVerse } from "./cleanverse";

export const SYSTEM_PROMPT = `You simplify a public-domain reference translation of a Bhagavad Gita verse into plain modern Hindi and English, in your own words.

You receive: the Devanagari Sanskrit verse and ONE public-domain English reference translation (1882, archaic style). The reference is grounding: it shows what the verse means. Your output must be your OWN wording — never copy phrases from the reference; simplify and modernize instead.

Rules:
- Every concrete noun and every verb of the Sanskrit must be reflected in the meaning. Do not drop ideas; do not add anything the verse does not say.
- Never read a verb form as a noun or a noun as a verb (e.g. gṛhṇāti = "takes", never "house"; vāsāṃsi = "garments", never "homes"; śarīrāṇi = "bodies", never "wears").
- Use standard everyday vocabulary only. No invented words, no technical jargon, no sectarian vocabulary.
- meaning_hi: modern plain Hindi, 1-2 sentences, at most 40 words.
- meaning_en: modern plain English, 1-2 sentences, at most 35 words.
- key_terms: at most 5 important words of the verse. For each give "sa" (the word exactly as it appears in the verse text), "hi" (short Hindi gloss using ordinary words that also appear in meaning_hi), "en" (short English gloss using ordinary words that also appear in meaning_en). If a word you chose does not appear in the verse text, do not include it.
- uncertain: list any words or ideas you were unsure about (empty array if none).
- If the verse is ambiguous, translate literally and record the ambiguity in "uncertain".
- Respond with ONLY a JSON object, no markdown, exactly this shape:
{"meaning_hi":"...","meaning_en":"...","key_terms":[{"sa":"...","hi":"...","en":"..."}],"uncertain":["..."]}`;

export function buildGenerationPrompt(v: CleanVerse, paraphrase = false): string {
  const extra = paraphrase
    ? "\n\nIMPORTANT: your previous rendering was too close to existing published translations. Paraphrase differently — same faithful meaning, entirely your own wording and sentence structure."
    : "";
  return `श्लोक ${v.id} | वक्ता: ${v.speaker}
संस्कृत:
${v.sanskrit}

सार्वजनिक डोमेन संदर्भ (Telang 1882):
${v.pd_reference}${extra}

JSON only.`;
}

/** Alias kept for the isolation test's naming. */
export const buildGenerationPromptSafe = buildGenerationPrompt;
