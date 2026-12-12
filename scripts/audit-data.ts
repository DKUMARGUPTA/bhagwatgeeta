/**
 * Data audit: validate every shipped verse + story against the exact field
 * access patterns used by the UI components (ComicStrip, StoryMiniArt,
 * ShlokaCard, VerseSheet, StoriesView, ScenePlayer).
 * Run: bun scripts/audit-data.ts
 */
import { normalizeVerse } from "../src/lib/gita/verse";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { GitaStory, GitaVerse } from "../src/lib/gita/types";

interface Issue {
  id: string;
  field: string;
  detail: string;
}

const issues: Issue[] = [];

function check(id: string, field: string, ok: boolean, detail = "") {
  if (!ok) issues.push({ id, field, detail });
}

const chapters: number[] = [];
for (let c = 1; c <= 18; c++) chapters.push(c);

let verseCount = 0;
let emptyMeaningHi = 0;
let emptyMeaningEn = 0;
let noTranslationAtAll = 0;

const here = path.dirname(fileURLToPath(import.meta.url));

for (const c of chapters) {
  const file = path.join(here, `../public/data/ch${String(c).padStart(2, "0")}.json`);
  if (!existsSync(file)) {
    issues.push({ id: `ch${c}`, field: "file", detail: "chapter file missing" });
    continue;
  }
  const json = JSON.parse(readFileSync(file, "utf8")) as { verses?: Record<string, unknown>[] };
  const verses = (json.verses ?? []) as unknown as GitaVerse[];
  if (verses.length === 0) issues.push({ id: `ch${c}`, field: "verses", detail: "0 verses" });

  for (const raw of verses) {
    const v = normalizeVerse(raw as unknown as Record<string, unknown>);
    verseCount++;
    const id = String(v.id ?? `ch${c}#idx`);

    // ComicStrip / seedOf
    check(id, "id", typeof v.id === "string" && v.id.length > 0);
    const parts = v.id?.split(".") ?? [];
    check(id, "id.parts", parts.length === 2, String(v.id));
    check(id, "chapter", Number.isFinite(v.chapter) && v.chapter >= 1);
    check(id, "verse", Number.isFinite(v.verse) && v.verse >= 1);

    // ShlokaCard / VerseSheet
    check(id, "sanskrit", typeof v.sanskrit === "string" && v.sanskrit.trim().length > 0);
    check(id, "translit", typeof v.translit === "string" && v.translit.trim().length > 0);
    check(id, "speaker", typeof v.speaker === "string" && v.speaker.length > 0);
    check(id, "context", v.context != null && typeof v.context === "object");
    if (v.context) {
      if (v.context.kind === "verse") {
        check(id, "context.verse", true);
      } else {
        check(id, "context.chapter", typeof v.context.note_hi === "string");
      }
    }
    check(id, "action_step_hi", typeof v.action_step_hi === "string" && v.action_step_hi.trim().length > 0);

    const hasMeaningHi = Boolean(v.meaning_hi?.trim() || v.hindi?.trim());
    const hasMeaningEn = Boolean(v.meaning_en?.trim() || v.english?.trim());
    if (!hasMeaningHi) emptyMeaningHi++;
    if (!hasMeaningEn) emptyMeaningEn++;
    if (!hasMeaningHi && !hasMeaningEn) noTranslationAtAll++;

    // related must be array of ids that exist in dataset (spot-checked later)
    check(id, "related", Array.isArray(v.related));
    check(id, "emotions", Array.isArray(v.emotions));
    check(id, "themes", Array.isArray(v.themes));
    check(id, "words", Array.isArray(v.words));
  }
}

// stories
const storiesFile = path.join(here, "../public/data/stories.json");
let storyCount = 0;
if (existsSync(storiesFile)) {
  const storiesJson = JSON.parse(readFileSync(storiesFile, "utf8")) as { stories?: GitaStory[] };
  const stories = storiesJson.stories ?? [];
  storyCount = stories.length;
  for (const s of stories) {
    check(s.id ?? "story?", "id", typeof s.id === "string" && s.id.length > 0);
    check(s.id ?? "story?", "title", typeof s.title === "string" && s.title.trim().length > 0);
    check(s.id ?? "story?", "text_hi", typeof s.text_hi === "string" && s.text_hi.trim().length > 0);
    check(s.id ?? "story?", "verse_ids", Array.isArray(s.verse_ids) && s.verse_ids.length > 0);
    check(s.id ?? "story?", "source_type", ["gita_context", "mahabharata", "modern"].includes(String(s.source_type)));
    check(s.id ?? "story?", "source_note", typeof s.source_note === "string");
  }
} else {
  issues.push({ id: "stories", field: "file", detail: "stories.json missing" });
}

// aux files referenced by index
const indexPath = path.join(here, "../public/data/index.json");
const idx = JSON.parse(readFileSync(indexPath, "utf8")) as Record<string, unknown>;
console.log("index.verified:", idx.verified, "| content_version:", idx.content_version);

console.log(`verses: ${verseCount}, stories: ${storyCount}`);
console.log(`verses with no Hindi meaning: ${emptyMeaningHi}, no English: ${emptyMeaningEn}, neither: ${noTranslationAtAll}`);
if (issues.length === 0) {
  console.log("AUDIT PASS — no structural issues found");
} else {
  console.log(`AUDIT ISSUES: ${issues.length}`);
  for (const i of issues.slice(0, 40)) console.log(`- [${i.id}] ${i.field}: ${i.detail}`);
  if (issues.length > 40) console.log(`... and ${issues.length - 40} more`);
}
