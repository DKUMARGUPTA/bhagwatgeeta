import type { GitaVerse } from "./types";
import { editDistance, normalizeText, tokenize } from "./text";

interface FieldSpec {
  weight: number;
  text: (v: GitaVerse) => string;
}

/**
 * BM25 field weights. Life situations carry the most signal because they are
 * the phrases users actually type. Context is NOT indexed (ADDENDUM v2 §2d):
 * the chapter-level notes diluted BM25 (A/B tested worse) and most verses
 * carried no verse-specific context at all.
 *
 * FIX PASS 2 Task 3 (search A/B): the clean-room meaning_hi/meaning_en are
 * appended as LOW-WEIGHT fields. They are inert for verses without meanings
 * (empty field) and only add matches where a meaning exists. Applied only if
 * the measured top-3 does not drop (see the Task 4 report).
 *
 * DEEP TEST 2.6 (SEARCH-1 fix): the Sanskrit source text (sanskrit,
 * translit_iast) is indexed at low weight. Users very often search by the
 * line they remember ("धर्मक्षेत्रे", "karmannyevadhikaraste"); without these
 * fields such queries returned zero hits. Safe by construction: situation
 * queries contain no Sanskrit tokens, so these fields only ADD matches for
 * Sanskrit/transliteration queries — they cannot dilute existing rankings.
 */
const FIELDS: FieldSpec[] = [
  { weight: 3.4, text: (v) => v.life_situations.join(" ") },
  { weight: 2.2, text: (v) => `${v.themes.join(" ")} ${v.emotions.join(" ")}` },
  { weight: 1.3, text: (v) => v.hindi ?? "" },
  { weight: 1.1, text: (v) => `${v.example_hi ?? ""} ${v.action_step_hi ?? ""}` },
  { weight: 0.9, text: (v) => v.english ?? "" },
  { weight: 0.8, text: (v) => v.meaning_hi ?? "" },
  { weight: 0.7, text: (v) => v.meaning_en ?? "" },
  // Sanskrit source text + romanisations (DEEP TEST 2.6 SEARCH-1).
  // normalizeText folds Devanagari → roman, so a Devanagari query and its
  // IAST spelling land on the same token set; sandhi compounds stay whole
  // tokens and match exactly as typed. `translit` is shipped in release data
  // (translit_iast is dev-only), so release builds index the split-sandhi
  // romanization too instead of an empty field.
  { weight: 1.0, text: (v) => v.sanskrit ?? "" },
  { weight: 0.9, text: (v) => `${v.translit_iast ?? ""} ${v.translit ?? ""}` },
  // Transliterated sandhi merges (DEEP TEST): users very often type the
  // unsplit sandhi compound in roman script ("karmaṇyevādhikāras te",
  // "karmaṇyevādhikāraste") while the IAST translit keeps the split form
  // ("karmaṇy evādhikāras te"). Index consecutive token pairs and triples of
  // the romanised source so both spellings match. Devanagari queries already
  // work via the unsplit sanskrit field; this field only ADDS matches for
  // roman sandhi spellings and cannot dilute existing rankings.
  { weight: 0.8, text: (v) => sandhiMergedText(v) },
];

export interface SearchResult {
  verse: GitaVerse;
  score: number;
  adjustedScore: number;
  matched: string[];
}

export interface SearchOptions {
  emotion?: string | null;
  domain?: string | null;
  exclude?: string[];
  limit?: number;
  /** Additional tokens derived from synonym expansion. */
  extraTokens?: string[];
  /** Emotion aliases — excluded from BM25 and handled by the boost. */
  emotionTokens?: string[];
  /** Allow vocabulary prefix matching (keyword search screens only). */
  prefixExpansion?: boolean;
  /** Require at least one matching token (default true). */
  requireMatch?: boolean;
  /** Normalized stopwords, used to strip filler from life-situation phrases. */
  phraseStopwords?: string[];
  /** Raw normalized query tokens (pre-stopword) for situation-phrase matching. */
  phraseTokens?: string[];
}

interface PreparedDoc {
  verse: GitaVerse;
  fields: { tokens: string[]; tf: Map<string, number>; length: number }[];
}

const K1 = 1.45;
/**
 * Per-field BM25 length-normalisation strength. Life situations are curated
 * phrase bags — a verse that lists many situations must not be punished for
 * being rich, so its field gets a much softer B than the prose fields.
 */
const B_FIELDS = [0.3, 0.6, 0.72, 0.72, 0.72, 0.72, 0.72, 0.72, 0.72, 0.72];

/**
 * Consecutive token pairs + triples of the romanised sanskrit source and the
 * shipped transliterations, joined without separators — so an unsplit sandhi
 * spelling typed by the user (split / half-split / fully-merged) finds the
 * verse. `translit` is present in release data; `translit_iast` only in dev.
 */
function sandhiMergedText(v: GitaVerse): string {
  const out: string[] = [];
  for (const text of [v.sanskrit ?? "", v.translit_iast ?? "", v.translit ?? ""]) {
    if (!text.trim()) continue;
    const toks = tokenize(normalizeText(text));
    for (let i = 0; i + 1 < toks.length; i++) out.push(toks[i] + toks[i + 1]);
    for (let i = 0; i + 2 < toks.length; i++) out.push(toks[i] + toks[i + 1] + toks[i + 2]);
  }
  return out.join(" ");
}

/**
 * Tokens shorter than this only match the curated fields (life situations and
 * theme/emotion labels). Two- and three-letter Hindi/English fragments
 * ("du", "jee", "lag") otherwise produce noisy hits in long prose fields.
 */
const SHORT_TOKEN = 4;

/** Weight of the life-situation phrase-coverage boost. */
const PHRASE_WEIGHT = 6;

/**
 * Words that are stopwords for BM25 but still carry sentiment inside a
 * curated situation phrase ("papa NAHI RAHE", "mann nahi LAGTA"). They are
 * kept when matching life-situation phrases.
 */
const PHRASE_KEEP = new Set([
  "nahi", "na", "raha", "rahi", "rahe", "gaya", "gayi", "gaye",
  "karta", "karti", "karu", "mila", "jee", "hua", "hui",
  "lagta", "lage", "lagi", "hota", "hoti", "hote",
]);

/**
 * Only real-world domains get the theme boost. Meta concepts such as "mind"
 * or "grief" overlap with emotions and would otherwise skew the ranking.
 */
const TOPICAL_DOMAINS = new Set([
  "career",
  "family",
  "relationship",
  "money",
  "health",
  "exam",
  "purpose",
]);

/**
 * A small, self-contained BM25 index over the verse database.
 * No CDN, no network, no embeddings — just tokens and term frequency.
 */
export class VerseSearchIndex {
  private docs: PreparedDoc[] = [];
  private avgdl: number[] = [];
  private df: Array<Map<string, number>> = [];
  private vocab = new Set<string>();
  private n = 0;

  constructor(verses: GitaVerse[]) {
    this.build(verses);
  }

  private build(verses: GitaVerse[]): void {
    this.docs = verses.map((verse) => ({
      verse,
      fields: FIELDS.map((field) => {
        const tokens = tokenize(normalizeText(field.text(verse)));
        const tf = new Map<string, number>();
        for (const t of tokens) {
          tf.set(t, (tf.get(t) ?? 0) + 1);
          this.vocab.add(t);
        }
        return { tokens, tf, length: tokens.length };
      }),
    }));

    this.n = this.docs.length;
    this.avgdl = FIELDS.map((_, fi) => {
      const total = this.docs.reduce((sum, d) => sum + d.fields[fi].length, 0);
      return this.n > 0 ? total / this.n : 1;
    });

    this.df = FIELDS.map((_, fi) => {
      const map = new Map<string, number>();
      for (const doc of this.docs) {
        for (const token of doc.fields[fi].tf.keys()) {
          map.set(token, (map.get(token) ?? 0) + 1);
        }
      }
      return map;
    });
  }

  get size(): number {
    return this.n;
  }

  private bm25(tf: number, dl: number, avgdl: number, idf: number, b: number): number {
    const norm = tf + K1 * (1 - b + b * (dl / (avgdl || 1)));
    return idf * ((tf * (K1 + 1)) / (norm || 1));
  }

  scoreDoc(
    doc: PreparedDoc,
    primaryTokens: string[],
    topicExpansion: string[],
    emotionExpansion: string[]
  ): { score: number; matched: string[] } {
    let score = 0;
    const matched = new Set<string>();
    const weighted: Array<{ token: string; weight: number }> = [
      ...primaryTokens.map((token) => ({ token, weight: 1 })),
      ...topicExpansion
        .filter((token) => token.length > 0 && !primaryTokens.includes(token))
        .map((token) => ({ token, weight: 0.6 })),
      ...emotionExpansion
        .filter((token) => token.length > 0 && !primaryTokens.includes(token))
        .map((token) => ({ token, weight: 0.25 })),
    ];

    for (let fi = 0; fi < FIELDS.length; fi++) {
      const field = doc.fields[fi];
      const avgdl = this.avgdl[fi];
      const shortAllowed = fi < 2;
      for (const { token, weight } of weighted) {
        if (!shortAllowed && token.length < SHORT_TOKEN) continue;
        const tf = field.tf.get(token) ?? 0;
        if (tf === 0) continue;
        const df = this.df[fi].get(token) ?? 0;
        const idf = Math.log(1 + (this.n - df + 0.5) / (df + 0.5));
        if (idf <= 0) continue;
        score += FIELDS[fi].weight * weight * this.bm25(tf, field.length, avgdl, idf, B_FIELDS[fi]);
        matched.add(token);
      }
    }

    return { score, matched: [...matched] };
  }

  /**
   * Rank verses for a free-text query.
   * Adds deterministic boosts for the detected emotion/domain and then
   * applies chapter diversity so results are not all from one chapter.
   */
  search(query: string, options: SearchOptions = {}): SearchResult[] {
    const limit = options.limit ?? 6;
    const emotionTokens = options.emotionTokens ?? [];
    const topicTokens = (options.extraTokens ?? []).filter(Boolean);
    const rawTokens = tokenize(normalizeText(query));
    // Prefix fallback for keyword search screens: "karm" should reach "karma".
    const expanded = new Set(rawTokens);
    if (options.prefixExpansion) {
      for (const token of rawTokens) {
        if (token.length < 3) continue;
        let added = 0;
        for (const word of this.vocab) {
          if (word === token) continue;
          if (word.startsWith(token) && word.length <= token.length + 3) {
            expanded.add(word);
            added += 1;
            if (added >= 2) break;
          }
        }
      }
    }
    const primaryTokens = [...expanded].filter(
      (t) => !emotionTokens.includes(t) && !topicTokens.includes(t)
    );
    const conceptTokens: string[] = [];
    if (options.emotion) conceptTokens.push(normalizeText(options.emotion));
    if (options.domain) conceptTokens.push(normalizeText(options.domain));
    for (const token of topicTokens) {
      if (!conceptTokens.includes(token)) conceptTokens.push(token);
    }

    const exclude = new Set(options.exclude ?? []);
    const phraseStop = new Set(
      (options.phraseStopwords ?? []).filter((w) => !PHRASE_KEEP.has(w))
    );
    const phraseQuery = new Set<string>();
    for (const t of [
      ...(options.phraseTokens ?? []),
      ...topicTokens,
      ...emotionTokens,
    ]) {
      if (t.length >= 2 && !phraseStop.has(t)) phraseQuery.add(t);
    }
    const scored: SearchResult[] = [];

    for (const doc of this.docs) {
      if (exclude.has(doc.verse.id)) continue;
      const { score, matched } = this.scoreDoc(doc, primaryTokens, topicTokens, emotionTokens);

      let boosted = score;
      // Emotion boosts tolerate taxonomy drift: the detected concept "grief"
      // should still recognise a verse tagged "sadness" or "sukh-dukh".
      if (options.emotion) {
        const emoAliases = emotionTokens.filter((t) => t.length >= 3);
        const inEmotions =
          doc.verse.emotions.includes(options.emotion) ||
          emoAliases.some((t) => doc.verse.emotions.some((e) => normalizeText(e).includes(t)));
        const inThemes =
          doc.verse.themes.includes(options.emotion) ||
          emoAliases.some((t) => doc.verse.themes.some((e) => normalizeText(e).includes(t)));
        if (inEmotions) boosted += 2.2;
        if (inThemes) boosted += 2.6;
      }
      if (options.domain && TOPICAL_DOMAINS.has(options.domain) && doc.verse.themes.includes(options.domain)) {
        boosted += 2.2;
      }
      for (const token of conceptTokens) {
        if (doc.verse.life_situations.some((s) => normalizeText(s).includes(token))) boosted += 0.6;
      }
      for (const token of emotionTokens) {
        if (token.length >= 4 && doc.verse.life_situations.some((s) => normalizeText(s).includes(token))) {
          boosted += 0.6;
        }
      }

      // Curated life situations are the phrases users actually type. Reward a
      // verse whose situation phrase overlaps the query, with fuzzy tolerance
      // for Hinglish spelling variants ("dub" ~ "doob").
      if (phraseQuery.size > 0) {
        let bestPhrase = 0;
        for (const sit of doc.verse.life_situations) {
          const sitTokens = tokenize(normalizeText(sit)).filter(
            (t) => t.length >= 2 && !phraseStop.has(t)
          );
          if (sitTokens.length === 0) continue;
          const matchedQ = new Set<string>();
          for (const t of sitTokens) {
            if (phraseQuery.has(t)) {
              matchedQ.add(t);
              continue;
            }
            if (t.length >= 4) {
              for (const q of phraseQuery) {
                if (q.length >= 4 && Math.abs(q.length - t.length) <= 1 && editDistance(q, t, 1) <= 1) {
                  matchedQ.add(q);
                  break;
                }
              }
            }
          }
          const hit = matchedQ.size;
          if (hit === 0) continue;
          // Prefer phrases that the query explains fully: "koi meri value nahi
          // karta" (4 tokens, 3 hits) over a long situation with a stray
          // "koi ... nahi". Precision keeps generic negations in check.
          const precision = Math.min(1, hit / sitTokens.length);
          const strength = (hit / phraseQuery.size) * Math.min(hit, 3) * (0.4 + 0.6 * precision);
          if (strength > bestPhrase) bestPhrase = strength;
        }
        boosted += bestPhrase * PHRASE_WEIGHT;
      }

      if (options.requireMatch !== false && matched.length === 0 && boosted <= score) continue;

      scored.push({ verse: doc.verse, score, adjustedScore: boosted, matched });
    }

    scored.sort((a, b) => b.adjustedScore - a.adjustedScore);

    const picked: SearchResult[] = [];
    const chapterCount = new Map<number, number>();
    const remaining = [...scored];

    while (picked.length < limit && remaining.length > 0) {
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const used = chapterCount.get(remaining[i].verse.chapter) ?? 0;
        const adjusted = remaining[i].adjustedScore * Math.pow(0.86, used);
        if (adjusted > bestScore) {
          bestScore = adjusted;
          bestIdx = i;
        }
      }
      const [best] = remaining.splice(bestIdx, 1);
      if (best) {
        best.adjustedScore = bestScore;
        picked.push(best);
        chapterCount.set(best.verse.chapter, (chapterCount.get(best.verse.chapter) ?? 0) + 1);
      }
    }

    return picked;
  }

  /** Find a verse by "2.47" style reference. */
  findByRef(ref: string): GitaVerse | null {
    return this.docs.find((d) => d.verse.id === ref)?.verse ?? null;
  }

  /** Resolve a verse's related[] ids to actual verse objects. */
  related(verse: GitaVerse, limit = 3): GitaVerse[] {
    const out: GitaVerse[] = [];
    for (const id of verse.related) {
      const found = this.findByRef(id);
      if (found) out.push(found);
      if (out.length >= limit) break;
    }
    return out;
  }

  /** All verses, ordered canonically. */
  all(): GitaVerse[] {
    return this.docs.map((d) => d.verse);
  }
}

/** Build the index only once per content load. */
let sharedIndex: VerseSearchIndex | null = null;

export function getSearchIndex(verses: GitaVerse[]): VerseSearchIndex {
  if (!sharedIndex || sharedIndex.size !== verses.length) {
    sharedIndex = new VerseSearchIndex(verses);
  }
  return sharedIndex;
}
