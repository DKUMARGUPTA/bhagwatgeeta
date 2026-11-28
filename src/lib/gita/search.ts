import type { GitaVerse } from "./types";
import { normalizeText, tokenize } from "./text";

interface FieldSpec {
  weight: number;
  text: (v: GitaVerse) => string;
}

/**
 * BM25 field weights. Life situations carry the most signal because they are
 * the phrases users actually type.
 */
const FIELDS: FieldSpec[] = [
  { weight: 3.4, text: (v) => v.life_situations.join(" ") },
  { weight: 2.2, text: (v) => `${v.themes.join(" ")} ${v.emotions.join(" ")}` },
  { weight: 1.9, text: (v) => `${v.context.situation_hi} ${v.context.arjun_state}` },
  { weight: 1.3, text: (v) => v.hindi },
  { weight: 1.1, text: (v) => `${v.example_hi} ${v.action_step_hi}` },
  { weight: 0.9, text: (v) => v.english },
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
}

interface PreparedDoc {
  verse: GitaVerse;
  fields: { tokens: string[]; tf: Map<string, number>; length: number }[];
}

const K1 = 1.45;
const B = 0.72;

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

  private bm25(tf: number, dl: number, avgdl: number, idf: number): number {
    const norm = tf + K1 * (1 - B + B * (dl / (avgdl || 1)));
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
      for (const { token, weight } of weighted) {
        const tf = field.tf.get(token) ?? 0;
        if (tf === 0) continue;
        const df = this.df[fi].get(token) ?? 0;
        const idf = Math.log(1 + (this.n - df + 0.5) / (df + 0.5));
        if (idf <= 0) continue;
        score += FIELDS[fi].weight * weight * this.bm25(tf, field.length, avgdl, idf);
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

    const exclude = new Set(options.exclude ?? []);
    const scored: SearchResult[] = [];

    for (const doc of this.docs) {
      if (exclude.has(doc.verse.id)) continue;
      const { score, matched } = this.scoreDoc(doc, primaryTokens, topicTokens, emotionTokens);

      let boosted = score;
      if (options.emotion && doc.verse.emotions.includes(options.emotion)) boosted += 1.2;
      if (options.domain && TOPICAL_DOMAINS.has(options.domain) && doc.verse.themes.includes(options.domain)) {
        boosted += 2.2;
      }
      if (options.emotion && doc.verse.themes.includes(options.emotion)) boosted += 1.3;
      for (const token of conceptTokens) {
        if (doc.verse.life_situations.some((s) => normalizeText(s).includes(token))) boosted += 0.6;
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
