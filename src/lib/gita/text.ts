/** Lightweight, dependency-free text normalisation for on-device NLU. */

const INDEPENDENT_VOWELS: Record<string, string> = {
  अ: "a", आ: "ā", इ: "i", ई: "ī", उ: "u", ऊ: "ū", ऋ: "ṛ", ॠ: "ṝ",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ṅ",
  च: "c", छ: "ch", ज: "j", झ: "jh", ञ: "ñ",
  ट: "ṭ", ठ: "ṭh", ड: "ḍ", ढ: "ḍh", ण: "ṇ",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "ś", ष: "ṣ", स: "s", ह: "h",
  ळ: "ḷ", ऴ: "ḻ",
  क्ष: "kṣ", त्र: "tr", ज्ञ: "jñ", श्र: "śr",
  "क़": "qa", "ख़": "kha", "ग़": "ġa", "ज़": "za", "फ़": "fa", "ड़": "ṛa", "ढ़": "ṛha",
};

const VOWEL_SIGNS: Record<string, string> = {
  "ा": "ā", "ि": "i", "ी": "ī", "ु": "u", "ू": "ū", "ृ": "ṛ", "ॄ": "ṝ",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
};

const OTHER_SIGNS: Record<string, string> = {
  "ं": "ṃ", "ँ": "ṃ", "ः": "ḥ", "ऽ": "'", "्": "",
};

const DIACRITIC_MAP: Record<string, string> = {
  ā: "a", ī: "i", ū: "u", ṛ: "r", ṝ: "r", ṃ: "m", ḥ: "h",
  ś: "s", ṣ: "s", ṭ: "t", ḍ: "d", ṇ: "n", ñ: "n", ṅ: "n", ḷ: "l", ḻ: "l",
  é: "e", è: "e", á: "a", à: "a", ä: "a", ë: "e", ö: "o", ü: "u",
};

const DEVANAGARI_RANGE = /[\u0900-\u097F]/;

function isDevanagari(ch: string): boolean {
  return DEVANAGARI_RANGE.test(ch);
}

/** Transliterate Devanagari to a readable Roman form (IAST-ish). */
export function devanagariToRoman(input: string): string {
  let out = "";
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const two = chars[i] + (chars[i + 1] ?? "");

    if (CONSONANTS[two]) {
      out += CONSONANTS[two] + "a";
      i += 1;
      continue;
    }
    if (INDEPENDENT_VOWELS[ch]) {
      out += INDEPENDENT_VOWELS[ch];
      continue;
    }
    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch] + "a";
      continue;
    }
    if (VOWEL_SIGNS[ch]) {
      if (out.endsWith("a")) out = out.slice(0, -1);
      out += VOWEL_SIGNS[ch];
      continue;
    }
    if (ch === "्") {
      if (out.endsWith("a")) out = out.slice(0, -1);
      continue;
    }
    if (OTHER_SIGNS[ch]) {
      out += OTHER_SIGNS[ch];
      continue;
    }
    out += ch;
  }
  return out;
}

/** Remove diacritics so "krodh", "krodha" and "kṛṣṇa" compare cleanly. */
export function stripDiacritics(input: string): string {
  let out = "";
  for (const ch of Array.from(input)) {
    out += DIACRITIC_MAP[ch] ?? ch;
  }
  return out;
}

/** Fold curly quotes, dashes, NBSP and zero-width characters. */
export function foldSymbols(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\u00A0/g, " ");
}

/**
 * Normalise a user utterance for matching:
 * lowercase, fold symbols, convert Devanagari to Roman, strip diacritics.
 * Devanagari must be converted in whole runs so virama and vowel signs can
 * remove the inherent "a" of the preceding consonant.
 */
export function normalizeText(input: string): string {
  const folded = foldSymbols(input).toLowerCase();
  let out = "";
  let run = "";
  for (const ch of Array.from(folded)) {
    if (isDevanagari(ch)) {
      run += ch;
      continue;
    }
    if (run) {
      out += devanagariToRoman(run);
      run = "";
    }
    out += ch;
  }
  if (run) out += devanagariToRoman(run);

  return stripDiacritics(out)
    .replace(/[^a-z0-9\s'\-]/g, " ")
    .replace(/[-']+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split normalised text into word tokens. */
export function tokenize(text: string): string[] {
  return text.split(" ").filter((t) => t.length > 0);
}

/**
 * Levenshtein edit distance with an early exit once `max` is exceeded.
 * Returns `max + 1` when the true distance is larger.
 */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a[i - 1];
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  const dist = prev[lb];
  return dist > max ? max + 1 : dist;
}

/** Deterministic small hash — used to pick stable template variants. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Pick a stable element from a list using the input as seed. */
export function pickStable<T>(list: readonly T[], seed: string): T {
  if (list.length === 0) {
    throw new Error("pickStable requires a non-empty list");
  }
  return list[hashString(seed) % list.length];
}

/** Title-case a label for display. */
export function titleCase(input: string): string {
  return input
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** Format a verse reference as "गीता 2.47" / "Gita 2.47". */
export function verseRef(verse: { chapter: number; verse: number }, lang: "hi" | "en"): string {
  return lang === "hi" ? `गीता ${verse.chapter}.${verse.verse}` : `Gita ${verse.chapter}.${verse.verse}`;
}
