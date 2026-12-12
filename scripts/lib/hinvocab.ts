/**
 * Hindi vocabulary check — ANALYSIS ONLY, NEVER SHIPPED (FIX PASS 2.5 Task 2).
 *
 * Builds a reference word list from:
 *   1. the restricted dataset Hindi translations (content-source/translation.json)
 *   2. the app's own Hindi strings (src/lib/gita/*.ts string literals,
 *      public/data/templates.json, public/data/synonyms.json)
 *
 * The generator never sees this list — the gate only flags meaning_hi tokens
 * that appear nowhere in either corpus, which a human reviewer then decides
 * about ("nonword?"). The vocabulary itself stays in content-review tooling.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DEVANAGARI_WORD = /[\u0900-\u097F]+/g;

/** Normalize a Hindi token: strip joiners, trailing danda/punct, keep base word. */
export function normalizeHiToken(w: string): string {
  return w
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[।॥.,!?;:"'()\[\]{}—–-]/g, "")
    .trim();
}

function collectDevanagariWords(text: string, into: Set<string>) {
  for (const raw of text.match(DEVANAGARI_WORD) ?? []) {
    const w = normalizeHiToken(raw);
    if (w.length >= 2) into.add(w);
  }
}

let cached: Set<string> | null = null;

/** Build (and memoize) the reference vocabulary. Analysis-only module. */
export function buildHindiVocab(): Set<string> {
  if (cached) return cached;
  const vocab = new Set<string>();

  // 1. restricted Hindi translations (7 translators)
  try {
    const translations = JSON.parse(
      readFileSync(join(root, "content-source", "translation.json"), "utf8")
    ) as { lang: string; description: string }[];
    for (const t of translations) {
      if (t.lang === "hindi") collectDevanagariWords(t.description, vocab);
    }
  } catch {
    /* translation.json optional for the vocab */
  }

  // 2. app Hindi strings: src/lib/gita/*.ts string literals
  const gitaLib = join(root, "src", "lib", "gita");
  if (existsSync(gitaLib)) {
    for (const f of readdirSync(gitaLib)) {
      if (!f.endsWith(".ts")) continue;
      const src = readFileSync(join(gitaLib, f), "utf8");
      // harvest all quoted string literals (single, double, backtick)
      for (const m of src.matchAll(/"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|`([^`]*)`/g)) {
        const literal = m[1] ?? m[2] ?? m[3] ?? "";
        if (/[\u0900-\u097F]/.test(literal)) collectDevanagariWords(literal, vocab);
      }
    }
  }

  // 3. shipped templates + synonyms (app-original Hindi)
  for (const f of ["templates.json", "synonyms.json"]) {
    try {
      const json = readFileSync(join(root, "public", "data", f), "utf8");
      if (/[\u0900-\u097F]/.test(json)) collectDevanagariWords(json.replace(/["\[\]{},:]/g, " "), vocab);
    } catch {
      /* optional */
    }
  }

  // 4. curated pilot meanings already accepted into review (human-checked Hindi)
  try {
    const state = JSON.parse(
      readFileSync(join(root, "content-review", "meanings", "state.json"), "utf8")
    ) as { verses: Record<string, { meaning_hi?: string; key_terms?: { hi: string }[] }> };
    for (const rec of Object.values(state.verses)) {
      if (rec.meaning_hi) collectDevanagariWords(rec.meaning_hi, vocab);
      for (const t of rec.key_terms ?? []) collectDevanagariWords(t.hi, vocab);
    }
  } catch {
    /* state optional */
  }

  cached = vocab;
  return vocab;
}

export interface VocabVerdict {
  unknown: string[];
  knownRatio: number;
}

/** Check a Hindi meaning: tokens not found in the reference vocabulary. */
export function checkHindiVocabulary(meaningHi: string, vocab: Set<string>): VocabVerdict {
  const tokens: string[] = [];
  for (const raw of meaningHi.match(DEVANAGARI_WORD) ?? []) {
    const w = normalizeHiToken(raw);
    if (w.length >= 2 && !tokens.includes(w)) tokens.push(w);
  }
  const unknown = tokens.filter((t) => !vocab.has(t));
  const knownRatio = tokens.length === 0 ? 1 : (tokens.length - unknown.length) / tokens.length;
  return { unknown, knownRatio };
}
