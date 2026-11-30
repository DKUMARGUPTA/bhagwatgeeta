import type { ConceptDef, Synonyms } from "./types";
import { editDistance, normalizeText, tokenize } from "./text";

export type Intent =
  | "question"
  | "example"
  | "meaning"
  | "more"
  | "story"
  | "listen"
  | "animate"
  | "greeting"
  | "thanks"
  | "save";

export interface ConceptScore {
  name: string;
  score: number;
  label_hi: string;
  label_en: string;
}

export interface NluResult {
  raw: string;
  normalized: string;
  tokens: string[];
  intent: Intent;
  emotion: string | null;
  emotionScore: number;
  domain: string | null;
  domainScore: number;
  confidence: number;
  matched: string[];
  verseRef: string | null;
  lowConfidence: boolean;
  /** Synonyms of the detected concepts — fed into search as expansion tokens. */
  expandedTokens: string[];
  /** Aliases of the detected emotion (handled by the emotion boost, not BM25). */
  emotionTokens: string[];
  /** Aliases of the detected topical domains. */
  topicTokens: string[];
}

interface AliasEntry {
  concept: string;
  alias: string;
  weight: number;
  label_hi: string;
  label_en: string;
}

const aliasCache = new Map<string, AliasEntry[]>();

function aliasIndex(kind: "emotions" | "domains", defs: Record<string, ConceptDef>): AliasEntry[] {
  const key = kind;
  const cached = aliasCache.get(key);
  if (cached) return cached;
  const list: AliasEntry[] = [];
  for (const [name, def] of Object.entries(defs)) {
    for (const alias of def.aliases) {
      const norm = normalizeText(alias);
      if (!norm) continue;
      list.push({
        concept: name,
        alias: norm,
        weight: def.weight,
        label_hi: def.label_hi,
        label_en: def.label_en,
      });
    }
  }
  aliasCache.set(key, list);
  return list;
}

function scoreConcepts(
  tokens: string[],
  fullText: string,
  entries: AliasEntry[]
): { scores: Map<string, number>; labels: Map<string, ConceptScore> } {
  const scores = new Map<string, number>();
  const labels = new Map<string, ConceptScore>();
  const add = (entry: AliasEntry, value: number) => {
    scores.set(entry.concept, (scores.get(entry.concept) ?? 0) + value);
    if (!labels.has(entry.concept)) {
      labels.set(entry.concept, {
        name: entry.concept,
        score: 0,
        label_hi: entry.label_hi,
        label_en: entry.label_en,
      });
    }
  };

  for (const entry of entries) {
    const words = entry.alias.split(" ");
    if (words.length > 1) {
      if (fullText.includes(entry.alias)) add(entry, entry.weight * 1.6);
      continue;
    }

    const exactIndex = tokens.indexOf(entry.alias);
    if (exactIndex >= 0) {
      // Earlier tokens are more likely to be the topic of the sentence.
      const positionBonus = 0.6 * (1 - exactIndex / Math.max(tokens.length, 1));
      add(entry, entry.weight * (1 + positionBonus));
      continue;
    }

    if (entry.alias.length >= 5) {
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.length < 4) continue;
        const maxDist = token.length >= 6 ? 2 : 1;
        if (Math.abs(token.length - entry.alias.length) > maxDist) continue;
        const dist = editDistance(token, entry.alias, maxDist);
        // A distance-2 match is only trusted when the first letter agrees —
        // otherwise unrelated words slip through ("kharab" ~ "sharam").
        if (dist <= maxDist && (dist <= 1 || token[0] === entry.alias[0])) {
          const positionBonus = 0.45 * (1 - i / Math.max(tokens.length, 1));
          add(entry, entry.weight * 0.85 * (1 + positionBonus));
          break;
        }
      }
    }
  }

  for (const [name, value] of scores) {
    const label = labels.get(name);
    if (label) label.score = value;
  }
  return { scores, labels };
}

const INTENT_RULES: Array<{ intent: Intent; pattern: RegExp }> = [
  // "जीवन का मतलब क्या है" is a purpose question, not a follow-up asking for
  // the meaning of the previous verse — guard it before the meaning rule.
  {
    intent: "question",
    pattern: /\b(jivan|jivana|jeevan|zindagi|zindagi|life)\b[^.?!]{0,24}\b(matlab|matalab|arth|artha|uddesya|uddeshya|purpose)\b/,
  },
  { intent: "example", pattern: /\b(example|examples|udaharan|udaharana|udahar|misal|drishtant|drashtant|illustration|instance)\b/ },
  { intent: "meaning", pattern: /\b(matlab|matalab|matalaba|meaning|meanings|arth|artha|explain|explain karo|samjha do|samjhao|samajhao|samjhayiye|define|vivaran)\b/ },
  { intent: "animate", pattern: /\b(animation|animate|animated|video|scene|visual)\b/ },
  { intent: "story", pattern: /\b(kahani|katha|kathah|story|stories|poori kahani|purn kahani|related story|katha batao)\b/ },
  { intent: "listen", pattern: /\b(sunao|sunaie|sunaiye|sunye|listen|play|padho|padh ke sunao|voice|audio)\b/ },
  { intent: "more", pattern: /\b(aur batao|aura batao|aur shlok|aura sloka|aur verse|more verse|next verse|agli baat|aur bataiye|aur btayo|one more)\b/ },
  { intent: "save", pattern: /\b(save|savez|bookmark|saved karo|save karo)\b/ },
  { intent: "thanks", pattern: /\b(thanks|thank you|dhanyavad|dhanyavshukriya|shukriya|thaku|thanku)\b/ },
];

/**
 * Greeting/politeness vocabulary for the STRICT greeting rule (ADDENDUM v2 §1a):
 * a message is a greeting only when it has at most 4 tokens and EVERY token is
 * a greeting/politeness word. "hi" as an emphatic particle ("me hi din",
 * "tum hi") is never a greeting, because the surrounding tokens are not in the
 * vocabulary.
 */
const GREETING_VOCAB = new Set([
  "namaste", "namasteji", "namaskar", "pranam", "pranaam",
  "hello", "helo", "hlo", "hey", "heyy", "heya", "hi", "hii", "hiii", "hy",
  "ram", "ramram", "radhe", "radheradhe", "jai", "shree", "shri", "krishna",
  "krishn", "siya", "sita", "sitaram", "sairam", "hariom", "om",
  "good", "morning", "evening", "night", "day",
  "ji", "aap", "ap", "kaise", "kaisa", "kaisi", "kya", "hal", "ho", "hai", "ha",
  "salam", "adab", "sat", "sriakal",
]);

/** True when the whole utterance is greeting/politeness words (<= 4 tokens). */
export function isPureGreeting(normalized: string): boolean {
  const tokens = tokenize(normalized);
  if (tokens.length === 0 || tokens.length > 4) return false;
  return tokens.every((t) => GREETING_VOCAB.has(t));
}

function detectIntent(normalized: string): Intent {
  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(normalized)) return rule.intent;
  }
  // Strict greeting: only pure greeting/politeness messages (see §1a).
  if (isPureGreeting(normalized)) return "greeting";
  return "question";
}

/** Extract a verse reference like "2.47" from raw input. */
function extractVerseRef(raw: string): string | null {
  const devanagariDigits: Record<string, string> = {
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
  };
  let text = raw;
  for (const [d, r] of Object.entries(devanagariDigits)) text = text.split(d).join(r);
  const match = text.match(/(?:gita|gitā|geeta|गीता)?\s*(\d{1,2})\s*[.\-/:]\s*(\d{1,3})/i);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = Number(match[2]);
  if (chapter < 1 || chapter > 18 || verse < 1) return null;
  return `${chapter}.${verse}`;
}

export interface NluOptions {
  /** Tokens shorter than this are ignored for fuzzy matching. */
  minFuzzyLength?: number;
}

/**
 * Understand a user utterance entirely on-device.
 * No network, no AI — synonym scoring plus fuzzy matching.
 */
export function understand(raw: string, synonyms: Synonyms, _options: NluOptions = {}): NluResult {
  const normalized = normalizeText(raw);
  const tokens = tokenize(normalized);
  const stop = new Set([...synonyms.stopwords.hi, ...synonyms.stopwords.en].map((s) => normalizeText(s)));
  const meaningful = tokens.filter((t) => !stop.has(t));

  const emotionEntries = aliasIndex("emotions", synonyms.emotions);
  const domainEntries = aliasIndex("domains", synonyms.domains);

  const emotionResult = scoreConcepts(meaningful, normalized, emotionEntries);
  const domainResult = scoreConcepts(meaningful, normalized, domainEntries);

  const emotionScores = [...emotionResult.scores.entries()]
    .map(([name, score]) => {
      const label = emotionResult.labels.get(name);
      return {
        name,
        score,
        label_hi: label?.label_hi ?? name,
        label_en: label?.label_en ?? name,
      };
    })
    .sort((a, b) => b.score - a.score);
  const domainScores = [...domainResult.scores.entries()]
    .map(([name, score]) => {
      const label = domainResult.labels.get(name);
      return {
        name,
        score,
        label_hi: label?.label_hi ?? name,
        label_en: label?.label_en ?? name,
      };
    })
    .sort((a, b) => b.score - a.score);

  const topEmotion = emotionScores[0] ?? null;
  const topDomain = domainScores[0] ?? null;

  const combined = Math.max(topEmotion?.score ?? 0, topDomain?.score ?? 0);
  const second = Math.max(
    emotionScores[1]?.score ?? 0,
    domainScores[1]?.score ?? 0,
    Math.min(topEmotion?.score ?? 0, topDomain?.score ?? 0)
  );

  let confidence = 0;
  if (combined > 0) {
    const dominance = combined / (combined + second * 0.85);
    confidence = Math.min(1, dominance * 0.85 + 0.15);
    if (!topEmotion || topEmotion.score === 0) confidence *= 0.75;
    if (combined >= 2) confidence = Math.min(1, confidence + 0.08);
  }

  const matched = Array.from(
    new Set([
      ...(topEmotion && topEmotion.score > 0 ? [topEmotion.name] : []),
      ...(topDomain && topDomain.score > 0 ? [topDomain.name] : []),
    ])
  );

  // Expand the query with the synonyms of every concept that clearly matched.
  // This bridges "परीक्षा" (pariksa) with life_situations written as "exam".
  // Meta domains duplicate the emotion vocabulary, so they are skipped here.
  const META_DOMAINS = new Set(["mind", "grief", "dilemma", "loneliness"]);
  const expansionConcepts: Array<{ name: string; score: number }> = [
    ...emotionScores.filter((s) => s.score >= 0.6).slice(0, 2),
    ...domainScores.filter((s) => s.score >= 0.6 && !META_DOMAINS.has(s.name)).slice(0, 1),
  ];
  const expanded = new Set<string>();
  const emotionTokens = new Set<string>();
  const topicTokens = new Set<string>();
  for (const concept of expansionConcepts) {
    const def = synonyms.emotions[concept.name] ?? synonyms.domains[concept.name];
    if (!def) continue;
    const aliases = [...def.aliases]
      .map((a) => normalizeText(a))
      .filter((a) => a.length > 0 && !a.includes(" ") && !stop.has(a))
      .sort((a, b) => a.length - b.length)
      .slice(0, 6);
    for (const alias of aliases) {
      expanded.add(alias);
      if (synonyms.emotions[concept.name]) emotionTokens.add(alias);
      else topicTokens.add(alias);
    }
  }

  const intent = detectIntent(normalized);
  const lowConfidence = confidence < 0.45 && intent === "question";

  return {
    raw,
    normalized,
    tokens: meaningful,
    intent,
    emotion: topEmotion && topEmotion.score > 0 ? topEmotion.name : null,
    emotionScore: topEmotion?.score ?? 0,
    domain: topDomain && topDomain.score > 0 ? topDomain.name : null,
    domainScore: topDomain?.score ?? 0,
    confidence,
    matched,
    verseRef: extractVerseRef(raw),
    lowConfidence,
    expandedTokens: [...expanded],
    emotionTokens: [...emotionTokens],
    topicTokens: [...topicTokens],
  };
}

/** Human label for a concept, used in clarifying chips and search filters. */
export function conceptLabel(
  kind: "emotion" | "domain",
  name: string,
  synonyms: Synonyms,
  lang: "hi" | "en"
): string {
  const defs = kind === "emotion" ? synonyms.emotions : synonyms.domains;
  const def = defs[name];
  if (!def) return name;
  return lang === "hi" ? def.label_hi : def.label_en;
}
