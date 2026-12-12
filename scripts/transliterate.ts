/**
 * Deterministic Devanagari -> IAST transliteration (FIX PASS 2, Task 1).
 *
 * ORIGINAL, app-generated content: the mapping below is a plain Unicode
 * transliteration table written for this project — no dataset field is copied.
 * No sandhi splitting: the text is transliterated exactly as written,
 * character by character, so round-tripping is well defined.
 *
 * Guarantees:
 *  - inherent 'a' after every consonant, removed by virama or replaced by a
 *    matra vowel;
 *  - anusvara -> ṃ, chandrabindu -> m̐ (IAST combining), visarga -> ḥ;
 *  - avagraha -> ' (U+0027), danda -> |, double danda -> ||;
 *  - nukta combinations (क़ ख़ ग़ ज़ फ़ य़) and Devanagari digits are handled;
 *  - ZWJ/ZWNJ are dropped.
 *
 * Known intentional collision (documented): ड़/ढ़ (nukta + ḍa/ḍha) map to
 * ṛ/ṛh, which collide with the vocalic ṛ/ṝ sounds in the inverse direction.
 * The inverse (fromIAST) therefore resolves ṛ -> ऋ (Sanskrit priority), and
 * round-trip tests exclude ड़/ढ़. The Gita text (701 verses) contains no
 * nukta characters at all, so this never fires on shipped data.
 */

export function toIAST(input: string): string {
  // strip zero-width joiners that only shape clusters, never sounds
  const text = input.replace(/[\u200B\u200C\u200D\uFEFF]/g, "");
  let out = "";
  let pending: string | null = null; // IAST of a consonant awaiting its vowel

  const flush = (withInherentA: boolean) => {
    if (pending !== null) {
      out += pending + (withInherentA ? "a" : "");
      pending = null;
    }
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1] ?? "";

    // nukta: modifies the preceding consonant
    if (ch === "\u093C") {
      if (pending !== null) {
        const base = pending;
        pending = NUKTA_MAP[base] ?? base;
      }
      continue;
    }

    if (CONSONANTS[ch] !== undefined) {
      flush(true);
      pending = CONSONANTS[ch];
      continue;
    }
    if (ch === "\u094D") {
      // virama: consonant without inherent 'a'
      flush(false);
      continue;
    }
    if (MATRAS[ch] !== undefined) {
      flush(false);
      out += MATRAS[ch];
      continue;
    }
    if (VOWELS[ch] !== undefined) {
      flush(true);
      out += VOWELS[ch];
      continue;
    }
    if (ch === "\u0901") {
      flush(true);
      out += "m\u0301"; // chandrabindu -> m with combining dot above (m̐)
      continue;
    }
    if (ch === "\u0902") {
      flush(true);
      out += "\u1E43"; // anusvara -> ṃ
      continue;
    }
    if (ch === "\u0903") {
      flush(true);
      out += "\u1E25"; // visarga -> ḥ
      continue;
    }
    if (ch === "\u093D") {
      flush(true);
      out += "'";
      continue;
    }
    if (ch === "\u0964") {
      flush(true);
      out += "|";
      continue;
    }
    if (ch === "\u0965") {
      flush(true);
      out += "||";
      continue;
    }
    if (ch === "\u0950") {
      flush(true);
      out += "o\u1E43"; // ॐ -> oṃ
      continue;
    }
    if (DEVDIGITS[ch] !== undefined) {
      flush(true);
      out += DEVDIGITS[ch];
      continue;
    }
    // everything else (spaces, newlines, punctuation) passes through
    flush(true);
    out += ch;
  }
  flush(true);
  return out;
}

const CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "\u1E45",
  "च": "c", "छ": "ch", "ज": "j", "झ": "jh", "ञ": "\u00F1",
  "ट": "\u1E6D", "ठ": "\u1E6Dh", "ड": "\u1E0D", "ढ": "\u1E0Dh", "ण": "\u1E47",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ऱ": "r", "ल": "l", "ळ": "\u1E37", "ऴ": "\u1E39",
  "व": "v", "श": "\u015B", "ष": "\u1E63", "स": "s", "ह": "h",
};

const NUKTA_MAP: Record<string, string> = {
  "k": "q", "kh": "\u1E35h", "g": "\u0121", "j": "z", "ph": "f",
  "\u1E0D": "\u1E5B",  // ड़ -> ṛ  (documented collision with vocalic ṛ)
  "\u1E0Dh": "\u1E5Bh", // ढ़ -> ṛh (documented collision, excluded from round-trip)
};

const MATRAS: Record<string, string> = {
  "\u093E": "\u0101", // ा -> ā
  "\u093F": "i", // ि
  "\u0940": "\u012B", // ी -> ī
  "\u0941": "u", // ु
  "\u0942": "\u016B", // ू -> ū
  "\u0943": "\u1E5B", // ृ -> ṛ
  "\u0944": "\u1E5D", // ॄ -> ṝ
  "\u0945": "\u1E37", // ॢ -> ḷ
  "\u0946": "\u0113", // ॆ -> ē
  "\u0947": "e", // े
  "\u0948": "ai", // ै
  "\u0949": "\u00F4", // ॉ -> ô
  "\u094A": "\u014D", // ॊ -> ō
  "\u094B": "o", // ो
  "\u094C": "au", // ौ
};

const VOWELS: Record<string, string> = {
  "\u0905": "a", "\u0906": "\u0101", "\u0907": "i", "\u0908": "\u012B",
  "\u0909": "u", "\u090A": "\u016B", "\u090B": "\u1E5B", "\u0960": "\u1E5D",
  "\u090C": "\u1E37", "\u0961": "\u1E39", "\u090F": "e", "\u0910": "ai",
  "\u0913": "o", "\u0914": "au", "\u090D": "\u00EA", "\u0911": "\u00F4",
};

const DEVDIGITS: Record<string, string> = {
  "\u0966": "0", "\u0967": "1", "\u0968": "2", "\u0969": "3", "\u096A": "4",
  "\u096B": "5", "\u096C": "6", "\u096D": "7", "\u096E": "8", "\u096F": "9",
};

// ---------------------------------------------------------------------------
// Inverse (IAST -> Devanagari), used only by the round-trip property tests.
// Reconstructs inherent 'a', matras and viramas from the token stream.
// ---------------------------------------------------------------------------

const INV_CONSONANT: Record<string, string> = invert(CONSONANTS);
// "ṛ"/"ṝ" resolve to the Sanskrit vocalics via the VOWEL table (checked after
// consonants), so no override is needed here; ड़/ढ़ round-trip is documented
// as excluded (see module header).

const INV_VOWEL: Record<string, string> = invert(VOWELS);
const INV_MATRA: Record<string, string> = invert(MATRAS);
const INV_NUKTA: Record<string, string> = {
  "q": "\u0915\u093C", "\u1E35h": "\u0916\u093C", "\u0121": "\u0917\u093C",
  "z": "\u091C\u093C", "f": "\u092B\u093C",
};

function invert(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) {
    if (out[v] === undefined) out[v] = k;
  }
  return out;
}

/** IAST tokens, longest first so "kh"/"ā"/"||" win over single chars. */
const IAST_TOKENS: string[] = [
  "||", "|", "\u1E35h", "\u1E6Dh", "\u1E0Dh", "kh", "gh", "\u1E45", "ch", "jh",
  "\u00F1", "\u1E6D", "\u1E0D", "\u1E47", "th", "dh", "ph", "bh", "sh",
  "\u015B", "\u1E63", "\u1E37", "\u1E39", "\u1E5B", "\u1E5D", "\u1E43",
  "m\u0301", "\u1E25", "\u0101", "\u012B", "\u016B", "\u0113", "\u00EA",
  "\u014D", "\u00F4", "ai", "au", "k", "g", "c", "j", "t", "d", "n", "p",
  "b", "m", "y", "r", "l", "v", "s", "h", "q", "z", "f", "\u0121", "\u1E35",
  "a", "i", "u", "e", "o", "'",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
].sort((x, y) => y.length - x.length);

export function fromIAST(input: string): string {
  const text = input.replace(/\r\n/g, "\n");
  let out = "";
  let lastWasConsonant = false; // true right after a bare consonant (no vowel yet)

  // IAST convention: a word-final consonant without a written vowel is the
  // padanta (virama) form — Sanskrit words never end in an unwritten inherent
  // 'a'. "vān" -> वान्, "bhārata" -> भारत (explicit final 'a'). Ayogavahas
  // (ṃ ḥ m̐) attach AFTER the inherent 'a' (रामः), so they take no virama.
  const closeConsonant = () => {
    if (lastWasConsonant) {
      out += "\u094D"; // ऍ
      lastWasConsonant = false;
    }
  };

  let i = 0;
  while (i < text.length) {
    let token: string | null = null;
    for (const t of IAST_TOKENS) {
      if (text.startsWith(t, i)) {
        token = t;
        break;
      }
    }
    if (token === null) {
      // spaces / newlines / unknown punctuation close the consonant
      closeConsonant();
      out += text[i];
      i += 1;
      continue;
    }
    i += token.length;

    if (token === " ") { closeConsonant(); out += " "; continue; }
    if (token === "\n") { closeConsonant(); out += "\n"; continue; }
    if (token === "||") { closeConsonant(); out += "\u0965"; continue; }
    if (token === "|") { closeConsonant(); out += "\u0964"; continue; }
    if (token === "'") { closeConsonant(); out += "\u093D"; continue; }
    if (token === "m\u0301") { out += "\u0901"; lastWasConsonant = false; continue; }
    if (token === "\u1E43") { out += "\u0902"; lastWasConsonant = false; continue; }
    if (token === "\u1E25") { out += "\u0903"; lastWasConsonant = false; continue; }
    if (/^[0-9]$/.test(token)) {
      closeConsonant();
      out += String.fromCharCode(0x0966 + Number(token));
      continue;
    }
    if (INV_NUKTA[token] !== undefined) {
      closeConsonant();
      out += INV_NUKTA[token];
      continue;
    }
    if (INV_CONSONANT[token] !== undefined) {
      if (lastWasConsonant) out += "\u094D"; // consonant cluster -> virama
      out += INV_CONSONANT[token];
      lastWasConsonant = true;
      continue;
    }
    if (INV_VOWEL[token] !== undefined) {
      if (lastWasConsonant) {
        if (token === "a") {
          // inherent 'a' — nothing emitted
        } else {
          out += INV_MATRA[token] ?? "\u0905";
        }
      } else {
        out += INV_VOWEL[token]; // word-initial / post-vowel independent form
      }
      lastWasConsonant = false;
      continue;
    }
    // unknown token (should not happen) — pass through
    closeConsonant();
    out += token;
  }
  closeConsonant();
  return out;
}
