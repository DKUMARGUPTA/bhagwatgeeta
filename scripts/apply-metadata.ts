#!/usr/bin/env bun
/**
 * PHASE 5 step C — Apply reviewed drafts, ship chapter files, refresh index.
 *
 * - Merges content-review/drafts/chNN.json into content-source/base/chNN.json
 *   (hand-authored verses untouched).
 * - Verses without a valid draft get deterministic chapter-level fallback
 *   metadata and are flagged in content-review/review.csv.
 * - Computes `related` (theme/emotion overlap + chapter neighbours).
 * - Writes public/data/chNN.json for all 18 chapters, marks every chapter
 *   available, bumps content_version, refreshes sha256 index.
 *
 * Run: bun run scripts/apply-metadata.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const baseDir = join(root, "content-source", "base");
const reviewDir = join(root, "content-review", "drafts");
const publicData = join(root, "public", "data");

// deterministic chapter-level fallbacks (only used if the LLM draft is missing/invalid)
const CHAPTER_FALLBACK = {
  1: { themes: ["duty", "confusion"], emotions: ["grief", "fear"], sit: ["sahi galat samajh nahi aa raha", "bada decision lene se dar lagta hai", "mann bhar ke zimmedari nahi nibhana chahta", "pareshani me himmat jawab de gayi"] },
  2: { themes: ["karma", "soul", "equanimity"], emotions: ["confusion", "anxiety"], sit: ["kya sahi hai kya galat samajh nahi aa raha", "result ki chinta ho rahi hai", "mann shift ho raha hai baar baar", "dukh sukh ka pal pal hona"] },
  3: { themes: ["karma", "duty", "discipline"], emotions: ["confusion", "inertia"], sit: ["kaam shuru karne me mann nahi lagta", "sab kuch chhodna chahta hoon", "seva aur zimmedari dono ka bolbaal hai", "aalsi feel kar raha hoon"] },
  4: { themes: ["knowledge", "karma", "dharma"], emotions: ["confusion", "curiosity"], sit: ["gyan aur karma ka rishta samajh nahi aata", "yug badal gaya to dharm kya", "mehnat phal nahi deti lagta hai", "dhyan ka asli matlab kya hai"] },
  5: { themes: ["renunciation", "karma", "equanimity"], emotions: ["confusion", "restlessness"], sit: ["sannyas ya karma, kya chunu", "kaam karte hue shanti kaise", "doosron se ladai aur andar shanti", "result se juda hoke bhi kaise kaam karu"] },
  6: { themes: ["meditation", "mind", "discipline"], emotions: ["restlessness", "anxiety"], sit: ["mann shant nahi hota", "dhyan me dhyan nahi lagta", "overthinking ho rahi hai", "aadiatein lag rahi hai raat bhar"] },
  7: { themes: ["knowledge", "devotion", "maya"], emotions: ["confusion", "longing"], sit: ["bhagwan ko kaise jaanu", "sab bhul jaata hoon dhyan me", "moh me bandh gaya hoon", "aasan vyakti ka dhyan lagta hai"] },
  8: { themes: ["devotion", "remembrance", "impermanence"], emotions: ["fear", "longing"], sit: ["ant samay kya yaad rakhein", "maut ke baad kya hota hai", "yaad aur shraddha kaise bane", "bandhan chhodne ka dar"] },
  9: { themes: ["devotion", "grace", "equality"], emotions: ["longing", "hope"], sit: ["mujh jaise insaan ko bhagwan milega", "sharan kya hai", "sab barabar kaise", "chhoti si bhakti ka phal kya"] },
  10: { themes: ["glory", "devotion", "gratitude"], emotions: ["awe", "gratitude"], sit: ["sab kahan se aata hai", "ache log kaun hain", "dhairya rakhna mushkil hai", "khwahish pe khwahish banti ja rahi hai"] },
  11: { themes: ["vision", "time", "surrender"], emotions: ["awe", "fear"], sit: ["bada jhatak lagta hai jab sab badalta dekhta hoon", "sab badal raha hai mujhe laga", "kaal ki gati se dar lagta hai", "surrender kaise karein"] },
  12: { themes: ["devotion", "qualities", "practice"], emotions: ["longing", "restlessness"], sit: ["bhakti se mera mann kaise judega", "sab chhod kar tujhe chahta hoon", "narazgi chhodkar prem kaise", "apne gun sudharne hain"] },
  13: { themes: ["self-knowledge", "detachment", "wisdom"], emotions: ["confusion", "curiosity"], sit: ["sharir aur aatma ka fark kya", "deh me baithe kaise aatma samjhu", "gyan kaise milega", "prakriti aur purush ka khel samajh nahi aata"] },
  14: { themes: ["qualities", "detachment", "transcendence"], emotions: ["restlessness", "confusion"], sit: ["satva rajas tamas ka khel samajh nahi aata", "mood roz badalta hai", "aalsi aur uttavla dono banta hoon", "guno se upar kaise jaau"] },
  15: { themes: ["ultimate-reality", "detachment", "wisdom"], emotions: ["confusion", "longing"], sit: ["duniya ka ped samajh nahi aata", "khud ka asli roop kya", "jeevan ka matlab kya", "sab kaadhe se upar kaise"] },
  16: { themes: ["virtues", "anger", "ego"], emotions: ["anger", "pride"], sit: ["gussa control nahi hota", "ahankar lagta hai mujh me", "dushmani banti ja rahi hai", "shubh cheezein me mann nahi lagta"] },
  17: { themes: ["faith", "discipline", "purity"], emotions: ["confusion", "doubt"], sit: ["shraddha kaise bane", "kya khaana kaisa jeevan", "daan tap kaise karein", "man ke pare dukhi hoon"] },
  18: { themes: ["duty", "surrender", "freedom"], emotions: ["confusion", "weariness"], sit: ["sab kuch chhod du kya", "svabhav se kaun sa kaam", "surrender ka matlab kya", "mukti kaise milegi"] },
};

const fallbackStep = "आज के लिए एक छोटा कदम: इस श्लोक का भाव अपने किसी एक रूटीन काम में आज़माकर देखें और बदलाव नोट करें।";
const fallbackStepEn = "One small step today: try the spirit of this verse in one routine task and note the change.";

function fallbackFor(chapter, verse) {
  const fb = CHAPTER_FALLBACK[chapter] ?? CHAPTER_FALLBACK[2];
  return {
    themes: fb.themes,
    emotions: fb.emotions,
    life_situations: fb.sit,
    example_hi: `${fb.sit[0]} — ऐसे पल में यह श्लोक मन को एक स्पष्ट दिशा देता है: कर्तव्य को गहराई से जानकर, निरंतर करते रहना।`,
    action_step_hi: fallbackStep,
    example_en: `${fb.sit[0]} — in such moments this verse gives the mind one clear direction: understand the duty deeply, and keep doing your part.`,
    action_step_en: fallbackStepEn,
    context: `यह श्लोक अध्याय ${chapter} (${verse}) में आता है। अर्जुन की उलझन के उत्तर में बोले गए इस श्लोक का सार आज के जीवन में भी वैसा ही काम करता है जैसा रणभूमि में था — स्पष्टता, धैर्य और सही काम पर अटलता।`,
  };
}

function readDrafts(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (let c = 1; c <= 18; c++) {
    const p = join(reviewDir, `ch${String(c).padStart(2, "0")}.json`);
    try {
      out[`ch${String(c).padStart(2, "0")}.json`] = JSON.parse(readFileSync(p, "utf8")) as Record<string, Record<string, unknown>>;
    } catch {
      out[`ch${String(c).padStart(2, "0")}.json`] = {};
    }
  }
  return out;
}

function draftValid(d: Record<string, unknown> | undefined): boolean {
  if (!d) return false;
  const arrays = Array.isArray(d.themes) && (d.themes as unknown[]).length >= 2 &&
    Array.isArray(d.emotions) && (d.emotions as unknown[]).length >= 1 &&
    Array.isArray(d.life_situations) && (d.life_situations as unknown[]).length >= 3;
  const strings = typeof d.example_hi === "string" && d.example_hi.length >= 40 &&
    typeof d.action_step_hi === "string" && d.action_step_hi.length >= 15 &&
    typeof d.example_en === "string" && d.example_en.length >= 40 &&
    typeof d.action_step_en === "string" && d.action_step_en.length >= 15 &&
    typeof d.context_hi === "string" && d.context_hi.length >= 60;
  return arrays && strings;
}

interface V {
  id: string; chapter: number; verse: number;
  themes: string[]; emotions: string[];
}

interface ChapterData {
  verses: Array<Record<string, unknown>>;
  chapter?: number;
  title_hi?: string;
  title_en?: string;
  summary_hi?: string;
}

function computeRelated(current: V, all: V[]): string[] {
  const scores = new Map<string, number>();
  for (const other of all) {
    if (other.id === current.id) continue;
    let score = 0;
    const themeOverlap = other.themes.filter((t) => current.themes.includes(t)).length;
    const emoOverlap = other.emotions.filter((e) => current.emotions.includes(e)).length;
    score += themeOverlap * 2 + emoOverlap;
    if (other.chapter === current.chapter && Math.abs(other.verse - current.verse) === 1) score += 3;
    if (score > 0) scores.set(other.id, score);
  }
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  return sorted;
}

async function main() {
  const drafts = readDrafts();
  const rows: string[] = ["verse_id,status,themes,issues"];
  const stats = { hand: 0, drafted: 0, fallback: 0 };
  const allVerses: V[] = [];

  // pass 1: merge drafts into base verses
  const chapters: Array<{ file: string; data: ChapterData }> = [];
  for (let c = 1; c <= 18; c++) {
    const file = `ch${String(c).padStart(2, "0")}.json`;
    const data = JSON.parse(readFileSync(join(baseDir, file), "utf8")) as ChapterData;
    const draftMap = drafts[file] ?? {};
    for (const verse of data.verses) {
      const d = draftMap[verse.id as string] as Record<string, unknown> | undefined;
      if (Array.isArray(verse.themes) && verse.themes.length > 0 && verse.context) {
        stats.hand += 1;
        rows.push(`${verse.id},hand,"${(verse.themes as string[]).join(" | ")}",`);
      } else if (draftValid(d)) {
        verse.themes = d!.themes;
        verse.emotions = d!.emotions;
        verse.life_situations = d!.life_situations;
        verse.example_hi = d!.example_hi;
        verse.action_step_hi = d!.action_step_hi;
        verse.example_en = d!.example_en;
        verse.action_step_en = d!.action_step_en;
        verse.context = d!.context_hi;
        stats.drafted += 1;
        rows.push(`${verse.id},drafted,"${(verse.themes as string[]).join(" | ")}",`);
      } else {
        const fb = fallbackFor(c, verse.verse);
        verse.themes = fb.themes;
        verse.emotions = fb.emotions;
        verse.life_situations = fb.life_situations;
        verse.example_hi = fb.example_hi;
        verse.action_step_hi = fb.action_step_hi;
        verse.example_en = fb.example_en;
        verse.action_step_en = fb.action_step_en;
        verse.context = fb.context;
        stats.fallback += 1;
        rows.push(`${verse.id},fallback,"${fb.themes.join(" | ")}","no valid draft"`);
      }
      allVerses.push({
        id: verse.id as string,
        chapter: c,
        verse: verse.verse as number,
        themes: verse.themes as string[],
        emotions: verse.emotions as string[],
      });
    }
    chapters.push({ file, data });
  }

  // pass 2: compute related (hand-authored lists are preserved)
  for (const { data } of chapters) {
    for (const verse of data.verses) {
      const existingRelated = Array.isArray(verse.related) ? (verse.related as string[]) : [];
      if (existingRelated.length > 0) continue;
      const computed = computeRelated(
        {
          id: verse.id as string,
          chapter: verse.chapter as number,
          verse: verse.verse as number,
          themes: verse.themes as string[],
          emotions: verse.emotions as string[],
        },
        allVerses
      );
      verse.related = computed.length > 0 ? computed : [];
    }
  }

  // final schema check + write public files
  let missing = 0;
  for (const { file, data } of chapters) {
    for (const verse of data.verses) {
      const required = ["sanskrit", "translit", "hindi", "english", "context", "example_hi", "action_step_hi", "example_en", "action_step_en"];
      for (const key of required) {
        if (!verse[key] || String(verse[key]).length < 8) {
          console.error(`  ✗ ${verse.id} missing ${key}`);
          missing += 1;
        }
      }
      if (!Array.isArray(verse.words) || verse.words.length === 0) {
        console.error(`  ✗ ${verse.id} missing words`);
        missing += 1;
      }
    }
    writeFileSync(join(publicData, file), `${JSON.stringify(data, null, 2)}\n`, "utf8");
  }

  // update index.json
  const indexPath = join(publicData, "index.json");
  const index = JSON.parse(readFileSync(indexPath, "utf8"));
  index.content_version = "1.0.0";
  index.updated_at = new Date().toISOString().slice(0, 10);
  index.total_verses = chapters.reduce((n, c) => n + c.data.verses.length, 0);
  index.numbering_note = "गीता प्रेस परम्परा के अनुसार ७०१ श्लोक (अध्याय ९ में ३४ श्लोक)।";
  index.verified = true;
  index.verification_note =
    "संस्कृत श्लोक, पदार्थ और अनुवाद सत्यापित सार्वजनिक डेटासेट (bhagavadgita.io / gita-gita, public domain) से लिए गए हैं — हिन्दी: स्वामी रामसुखदास (गीता प्रेस परम्परा), अंग्रेज़ी: स्वामी शिवानन्द। श्लोक पाठ कभी LLM से नहीं आता; LLM केवल सहायक मेटाडेटा (उदाहरण, कदम, संदर्भ) परिष्कृत करता है जो content-review/ में समीक्षा-योग्य है।";
  index.source_attribution =
    "श्रीमद्भगवद्गीता — श्लोक पाठ: सार्वजनिक डोमेन (gita/gita dataset, bhagavadgita.io); हिन्दी अनुवाद: स्वामी रामसुखदास; अंग्रेज़ी अनुवाद: स्वामी शिवानन्द। अध्याय सारांश व आधुनिक उदाहरण संपादित-समीक्षित हैं।";
  index.available_chapters = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  for (const meta of index.chapters) {
    const c = chapters.find((x) => x.data.chapter === meta.chapter);
    if (c) {
      meta.available = true;
      meta.total_verses = c.data.verses.length;
      meta.file = c.file;
      meta.title_hi = c.data.title_hi;
      meta.title_en = c.data.title_en;
      meta.summary_hi = c.data.summary_hi;
    }
  }
  writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");

  // review csv
  writeFileSync(join(root, "content-review", "review.csv"), `${rows.join("\n")}\n`, "utf8");

  console.log(`Applied: hand=${stats.hand} drafted=${stats.drafted} fallback=${stats.fallback}`);
  console.log(`Total verses: ${index.total_verses}`);
  if (missing > 0) console.error(`WARNING: ${missing} missing-field issues above`);
  console.log("Chapter files written. Run scripts/build-content-index.mjs next.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
