import { CONTENT_VERSION, DATA_BASE } from "./config";
import { idbClear, idbGet, idbSet } from "./idb";
import type {
  GitaChapter,
  GitaIndex,
  GitaVerse,
  GitaStoryFile,
  Motifs,
  Synonyms,
  Templates,
} from "./types";

interface CachedPayload<T> {
  v: string;
  data: T;
}

let indexPromise: Promise<GitaIndex> | null = null;
let allVersesPromise: Promise<GitaVerse[]> | null = null;
let auxPromise: Promise<GitaAux> | null = null;
const chapterPromises = new Map<number, Promise<GitaChapter | null>>();

export interface GitaAux {
  synonyms: Synonyms;
  templates: Templates;
  stories: GitaStoryFile;
  motifs: Motifs;
}

async function fetchJson<T>(file: string): Promise<T> {
  const cached = await idbGet<CachedPayload<T>>("content", file);
  if (cached && cached.v === CONTENT_VERSION) return cached.data;

  const res = await fetch(`${DATA_BASE}/${file}?v=${CONTENT_VERSION}`, {
    cache: "no-cache",
  });
  if (!res.ok) throw new Error(`Content load failed: ${file} (${res.status})`);
  const data = (await res.json()) as T;
  await idbSet<CachedPayload<T>>("content", file, { v: CONTENT_VERSION, data });
  return data;
}

/** Load index.json; falls back to the cached copy when offline. */
export function getIndex(): Promise<GitaIndex> {
  if (!indexPromise) {
    indexPromise = (async () => {
      try {
        return await fetchJson<GitaIndex>("index.json");
      } catch (err) {
        const cached = await idbGet<CachedPayload<GitaIndex>>("content", "index.json");
        if (cached) return cached.data;
        throw err;
      }
    })();
  }
  return indexPromise;
}

export function getChapter(chapter: number): Promise<GitaChapter | null> {
  const existing = chapterPromises.get(chapter);
  if (existing) return existing;

  const p = (async () => {
    const index = await getIndex();
    const meta = index.chapters.find((c) => c.chapter === chapter);
    if (!meta || !meta.available) return null;
    try {
      return await fetchJson<GitaChapter>(meta.file);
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
      const [synonyms, templates, stories, motifs] = await Promise.all([
        fetchJson<Synonyms>("synonyms.json"),
        fetchJson<Templates>("templates.json"),
        fetchJson<GitaStoryFile>("stories.json"),
        fetchJson<Motifs>("motifs.json"),
      ]);
      return { synonyms, templates, stories, motifs };
    })();
  }
  return auxPromise;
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

/** Clear cached content (called after a content version bump). */
export async function resetContentCache(): Promise<void> {
  indexPromise = null;
  allVersesPromise = null;
  auxPromise = null;
  chapterPromises.clear();
  await idbClear("content");
}
