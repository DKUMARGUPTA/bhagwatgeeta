/** Shared types for the text-only Gita content database. */

export interface GitaWord {
  w: string;
  m: string;
}

/**
 * Context is stored in two shapes (ADDENDUM v2 §2) and normalized at load
 * time by `normalizeVerse`:
 *  - kind "verse": verse-specific {setting, arjun_state, situation_hi}
 *    (hand-authored verses) — may be shown as Arjuna's parallel;
 *  - kind "chapter": chapter-level/generic Hindi note (dataset string) —
 *    labelled "अध्याय संदर्भ", NEVER presented as Arjuna's situation.
 */
export type VerseContext =
  | { kind: "verse"; setting: string; arjun_state: string; situation_hi: string }
  | { kind: "chapter"; note_hi: string };

export type MetaStatus = "curated" | "draft" | "fallback";

export interface GitaVerse {
  id: string;
  chapter: number;
  verse: number;
  speaker: string;
  sanskrit: string;
  translit: string;
  words: GitaWord[];
  hindi: string;
  english: string;
  context: VerseContext;
  themes: string[];
  emotions: string[];
  life_situations: string[];
  example_hi: string;
  example_en?: string;
  action_step_hi: string;
  action_step_en?: string;
  related: string[];
  source_note?: string;
  /** Metadata provenance (ADDENDUM v2 §3): curated = hand-authored, draft = LLM-drafted, fallback = template. */
  meta_status?: MetaStatus;
  meta_source?: string;
  meta_reviewed_at?: string | null;
  /** Optional hand-authored scene DSL (phase 3). */
  scene?: Record<string, unknown>;
}

export interface GitaChapter {
  chapter: number;
  title_hi: string;
  title_en: string;
  total_verses: number;
  summary_hi: string;
  verses: GitaVerse[];
}

export interface GitaChapterMeta {
  chapter: number;
  title_hi: string;
  title_en: string;
  total_verses: number;
  file: string;
  available: boolean;
  summary_hi?: string;
}

export interface GitaIndex {
  schema_version: number;
  content_version: string;
  updated_at: string;
  verified: boolean;
  verification_note: string;
  source_attribution: string;
  total_verses: number;
  available_chapters: number[];
  chapters: GitaChapterMeta[];
  aux_files: Record<string, string>;
  files: Record<string, { sha256: string; bytes: number }>;
  storage: { type: string; note: string };
  meta_status_counts?: { curated: number; draft: number; fallback: number };
  numbering_edition?: { name_hi: string; name_en: string; total_verses: number };
}

export type StorySourceType = "gita_context" | "mahabharata" | "modern";

export interface GitaStory {
  id: string;
  title: string;
  source_type: StorySourceType;
  text_hi: string;
  verse_ids: string[];
  source_note: string;
}

export interface GitaStoryFile {
  version: number;
  note: string;
  source_labels: Record<string, { hi: string; en: string }>;
  stories: GitaStory[];
}

export interface ConceptDef {
  label_hi: string;
  label_en: string;
  weight: number;
  aliases: string[];
}

export interface Synonyms {
  version: number;
  note: string;
  stopwords: { hi: string[]; en: string[] };
  translit: Record<string, string>;
  emotions: Record<string, ConceptDef>;
  domains: Record<string, ConceptDef>;
}

export interface Templates {
  version: number;
  note: string;
  empathy: Record<string, { hi: string[]; en: string[] }>;
  parallel_intro: { hi: string; en: string };
  arjun_parallel: { hi: string; en: string };
  chapter_ref: { hi: string; en: string };
  clarify: { hi: { text: string; chips: string[] }; en: { text: string; chips: string[] } };
  no_match: { hi: string; en: string };
  low_confidence: { hi: string; en: string };
  followups: Record<string, { hi: string; en: string }>;
  chips: { hi: Record<string, string>; en: Record<string, string> };
}

export type LicenseStatus = "pd" | "original" | "permission" | "unverified" | "restricted";

/** Provenance class record (ADDENDUM v2 §6). */
export interface ProvenanceClass {
  label_hi: string;
  label_en: string;
  source: string;
  author: string;
  edition?: string;
  license_status: LicenseStatus;
  status: string;
  evidence?: string;
  shipped?: boolean;
}

/** provenance.json — per-field provenance for the content database. */
export interface Provenance {
  version: number;
  note: string;
  mode?: "release" | "dev";
  numbering_edition: { name_hi: string; name_en: string; total_verses: number; note?: string };
  classes: Record<string, ProvenanceClass>;
  verse_fields: Record<string, string>;
  verse_overrides: Record<string, Record<string, ProvenanceClass>>;
}

export interface MotifDef {
  label_hi: string;
  asset: string;
  mood: string;
}

export interface Palette {
  bg: string;
  fg: string;
  accent: string;
  particles: string;
}

export interface Motifs {
  version: number;
  note: string;
  motifs: Record<string, MotifDef>;
  palettes: Record<string, Palette>;
  templates: Record<string, string>;
}

export interface LangPair {
  hi: string;
  en: string;
}
