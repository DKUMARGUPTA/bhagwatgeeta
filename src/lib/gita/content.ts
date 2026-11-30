import { DATA_BASE } from "./config";
import { idbGet, idbSet } from "./idb";
import { normalizeVerse } from "./verse";
import type {
  GitaChapter,
  GitaIndex,
  GitaVerse,
  GitaStoryFile,
  Motifs,
  Provenance,
  Synonyms,
  Templates,
} from "./types";

let indexPromise: Promise<GitaIndex> | null = null;
let allVersesPromise: Promise<GitaVerse[]> | null = null;
let auxPromise: Promise<GitaAux> | null = null;
const chapterPromises = new Map<number, Promise<GitaChapter | null>>();

export interface GitaAux {
  synonyms: Synonyms;
  templates: Templates;
  stories: GitaStoryFile;
  motifs: Motifs;
  provenance: Provenance | null;
}

/**
 * index.json is small and is the source of truth for content hashes, so it is
 * always fetched when online and cached for offline use.
 */
export function getIndex(): Promise<GitaIndex> {
  if (!indexPromise) {
    indexPromise = (async () => {
      try {
        const res = await fetch(`${DATA_BASE}/index.json`, { cache: "no-cache" });
        if (!res.ok) throw new Error(`index.json ${res.status}`);
        const data = (await res.json()) as GitaIndex;
        await idbSet<GitaIndex>("content", "index.json", data);
        return data;
      } catch (err) {
        const cached = await idbGet<GitaIndex>("content", "index.json");
        if (cached) return cached;
        throw err;
      }
    })();
  }
  return indexPromise;
}

/**
 * Content files are cached by their sha256 from index.json.
 * Editing a chapter and re-running the indexer changes the hash,
 * so every device picks up the new text on its next online visit.
 */
async function fetchJson<T>(file: string): Promise<T> {
  const index = await getIndex();
  const hash = index.files?.[file]?.sha256;
  const key = hash ? `${file}:${hash.slice(0, 16)}` : file;

  const cached = await idbGet<T>("content", key);
  if (cached) return cached;

  const res = await fetch(`${DATA_BASE}/${file}${hash ? `?v=${hash.slice(0, 8)}` : ""}`, {
    cache: "no-cache",
  });
  if (!res.ok) throw new Error(`Content load failed: ${file} (${res.status})`);
  const data = (await res.json()) as T;
  await idbSet<T>("content", key, data);
  return data;
}

export function getChapter(chapter: number): Promise<GitaChapter | null> {
  const existing = chapterPromises.get(chapter);
  if (existing) return existing;

  const p = (async () => {
    const index = await getIndex();
    const meta = index.chapters.find((c) => c.chapter === chapter);
    if (!meta || !meta.available) return null;
    try {
      const ch = await fetchJson<GitaChapter>(meta.file);
      // Normalize verse records at load time (context union, ADDENDUM v2 §2b).
      return { ...ch, verses: ch.verses.map((v) => normalizeVerse(v as unknown as Record<string, unknown>)) };
    } catch {
      return null;
    }
  })();

  chapterPromises.set(chapter, p);
  return p;
}

/** Load every available chapter in parallel and flatten into one sorted list. */
export function getAllVerses(): Promise<GitaVerse[]> {
  if (!allVersesPromise) {
    allVersesPromise = (async () => {
      const index = await getIndex();
      const available = index.chapters.filter((c) => c.available);
      const chapters = await Promise.all(available.map((c) => getChapter(c.chapter)));
      const verses = chapters
        .filter((c): c is GitaChapter => Boolean(c))
        .flatMap((c) => c.verses);
      verses.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
      return verses;
    })();
  }
  return allVersesPromise;
}

export async function getVerse(id: string): Promise<GitaVerse | null> {
  const [chapterStr, verseStr] = id.split(".");
  const chapter = Number(chapterStr);
  const verse = Number(verseStr);
  if (!Number.isFinite(chapter) || !Number.isFinite(verse)) return null;
  const ch = await getChapter(chapter);
  return ch?.verses.find((v) => v.verse === verse) ?? null;
}

export function getAux(): Promise<GitaAux> {
  if (!auxPromise) {
    auxPromise = (async () => {
      const [synonyms, templates, stories, motifs, provenance] = await Promise.all([
        fetchJson<Synonyms>("synonyms.json"),
        fetchJson<Templates>("templates.json"),
        fetchJson<GitaStoryFile>("stories.json"),
        fetchJson<Motifs>("motifs.json"),
        // provenance.json is hashed in index.json; older cached indexes may
        // not carry it, so a load failure is tolerated.
        fetchJsonSafe<Provenance>("provenance.json"),
      ]);
      return { synonyms, templates, stories, motifs, provenance };
    })();
  }
  return auxPromise;
}

async function fetchJsonSafe<T>(file: string): Promise<T | null> {
  try {
    return await fetchJson<T>(file);
  } catch {
    return null;
  }
}

/** Parse "2.47", "2-47", "Gita 2.47", "गीता २.४७" into "2.47". */
export function parseVerseRef(input: string): string | null {
  const devanagariDigits: Record<string, string> = {
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
  };
  let text = input;
  for (const [d, r] of Object.entries(devanagariDigits)) {
    text = text.split(d).join(r);
  }
  const match = text.match(/(?:gita|gitā|geeta|गीता)?\s*(\d{1,2})\s*[.\-/:]\s*(\d{1,3})/i);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = Number(match[2]);
  if (chapter < 1 || chapter > 18) return null;
  return `${chapter}.${verse}`;
}
