/**
 * The clean-room generation prompt (FIX PASS 2, Task 2).
 *
 * Shared by scripts/gen-meanings.ts and scripts/cleanroom-test.ts so the
 * tested prompt IS the production prompt. Takes ONLY a CleanVerse — restricted
 * fields are structurally impossible to include (see lib/cleanverse.ts).
 */
import type { CleanVerse } from "./cleanverse";

export const SYSTEM_PROMPT = `You are a careful Sanskrit translator producing ORIGINAL, plain-language renderings of Bhagavad Gita verses for a general audience. You must work from the Sanskrit alone.

Rules:
- Faithful to what the Sanskrit verse actually says. No commentary, no examples, no sectarian slant, nothing the verse does not say.
- meaning_hi: modern plain Hindi, 1-2 sentences, at most 40 words.
- meaning_en: modern plain English, 1-2 sentences, at most 35 words.
- key_terms: at most 5 important words of the verse. For each give "sa" (the word exactly as it appears in the verse text), "hi" (short Hindi gloss), "en" (short English gloss). If a word you chose does not appear in the verse text, do not include it.
- uncertain: list any words or ideas you were unsure about (empty array if none).
- If the verse is ambiguous, translate literally and say what is ambiguous in "uncertain".
- Respond with ONLY a JSON object, no markdown, exactly this shape:
{"meaning_hi":"...","meaning_en":"...","key_terms":[{"sa":"...","hi":"...","en":"..."}],"uncertain":["..."]}`;

export function buildGenerationPrompt(v: CleanVerse, paraphrase = false): string {
  const extra = paraphrase
    ? "\n\nIMPORTANT: your previous rendering was too close to existing published translations. Paraphrase differently — same faithful meaning, entirely your own wording and sentence structure."
    : "";
  return `श्लोक ${v.id} | वक्ता: ${v.speaker}\nसंस्कृत:\n${v.sanskrit}${extra}\n\nJSON only.`;
}

/** Alias kept for the isolation test's naming. */
export const buildGenerationPromptSafe = buildGenerationPrompt;
