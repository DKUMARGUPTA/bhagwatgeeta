/**
 * Clean-room isolation boundary (FIX PASS 2 Task 2 + FIX PASS 2.5 Task 2).
 *
 * The meaning generator's ONLY permissible inputs are:
 *   - the Devanagari verse text,
 *   - chapter.verse and speaker,
 *   - the PUBLIC-DOMAIN reference translation (Telang 1882), passed explicitly
 *     by the orchestrator — never copied from a raw verse record.
 *
 * Restricted dataset translations, word meanings and the dataset
 * transliteration remain structurally impossible to include: this module is
 * the single place where a full verse record is projected down to the
 * clean-room shape, and the restricted fields simply do not exist on
 * CleanVerse. Verified behaviorally by scripts/cleanroom-test.ts with canary
 * strings (restricted canaries must never leak; the PD canary is the ONLY
 * extra input allowed to appear).
 */

export interface CleanVerse {
  id: string;
  chapter: number;
  verse: number;
  speaker: string;
  sanskrit: string;
  /** Public-domain reference translation (Telang 1882) — the ONLY permitted extra input. */
  pd_reference: string;
}

const ALLOWED = new Set(["id", "chapter", "verse", "speaker", "sanskrit"]);

/** Project a full verse record down to the clean-room shape (no PD here —
 *  the PD reference is attached separately from content-source/pd). */
export function toCleanVerse(raw: Record<string, unknown>): Omit<CleanVerse, "pd_reference"> {
  const out: Record<string, unknown> = {};
  for (const key of ALLOWED) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  return out as unknown as Omit<CleanVerse, "pd_reference">;
}

/** Attach the PD reference (the only allowed extra input) to a clean verse. */
export function withPdReference(clean: Omit<CleanVerse, "pd_reference">, pdReference: string): CleanVerse {
  return { ...clean, pd_reference: pdReference };
}
