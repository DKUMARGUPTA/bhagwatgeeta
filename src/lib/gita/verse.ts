/**
 * Verse normalization shared by the app loaders and the test harnesses.
 * The dataset stores `context` in two shapes (see ADDENDUM v2 §2):
 *   - a plain Hindi string (chapter-level/generic note) for most verses,
 *   - an object {setting, arjun_state, situation_hi} for hand-authored verses.
 * normalizeVerse folds both into one runtime shape at load time.
 */
import type { GitaVerse } from "./types";

export type VerseContextLike =
  | { kind: "verse"; setting: string; arjun_state: string; situation_hi: string }
  | { kind: "chapter"; note_hi: string };

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  const s = value.replace(/\s+/g, " ").trim();
  return s === "undefined" || s === "null" ? "" : s;
}

/** Fold the two stored shapes of `context` into one runtime union. */
export function normalizeContext(raw: unknown): VerseContextLike {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const setting = cleanText(o.setting);
    const arjunState = cleanText(o.arjun_state);
    const situation = cleanText(o.situation_hi);
    if (setting || arjunState || situation) {
      return { kind: "verse", setting, arjun_state: arjunState, situation_hi: situation };
    }
    return { kind: "chapter", note_hi: "" };
  }
  if (typeof raw === "string") {
    return { kind: "chapter", note_hi: cleanText(raw) };
  }
  return { kind: "chapter", note_hi: "" };
}

/** Normalize one verse record at load time (context shape, meta passthrough). */
export function normalizeVerse(raw: Record<string, unknown>): GitaVerse {
  return {
    ...(raw as unknown as GitaVerse),
    context: normalizeContext(raw.context) as unknown as GitaVerse["context"],
  };
}
