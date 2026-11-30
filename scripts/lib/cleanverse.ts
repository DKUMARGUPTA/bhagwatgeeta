/**
 * Clean-room isolation boundary (FIX PASS 2, Task 2).
 *
 * The meaning generator's ONLY permissible input is the Devanagari verse text
 * plus chapter.verse and speaker. This module is the single place where a full
 * verse record (which carries restricted translations, word meanings and the
 * dataset transliteration) is projected down to the clean-room shape. Nothing
 * else in the meaning pipeline is allowed to touch the raw records — enforced
 * by the CleanVerse type (the restricted fields simply do not exist on it) and
 * verified behaviorally by scripts/cleanroom-test.ts with canary strings.
 */

export interface CleanVerse {
  id: string;
  chapter: number;
  verse: number;
  speaker: string;
  sanskrit: string;
}

const ALLOWED = new Set(["id", "chapter", "verse", "speaker", "sanskrit"]);

/** Project a full verse record down to the clean-room shape. */
export function toCleanVerse(raw: Record<string, unknown>): CleanVerse {
  const out: Record<string, unknown> = {};
  for (const key of ALLOWED) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  return out as unknown as CleanVerse;
}
