#!/usr/bin/env bun
/**
 * PHASE 5 — metadata drafting pipeline.
 *
 * Rule of the house: verse TEXT (sanskrit/hindi/english/words) always comes
 * from a verified source in public/data/*.json. The LLM in this script only
 * DRAFTS the surrounding metadata (themes, emotions, life_situations phrases,
 * a modern example, one action step). Drafts are written to content-review/
 * and never applied to the shipped JSON without --apply.
 *
 * Usage:
 *   bun run scripts/generate-metadata.mjs                 # draft missing fields only
 *   bun run scripts/generate-metadata.mjs --verse 2.14    # force one verse
 *   bun run scripts/generate-metadata.mjs --apply         # apply reviewed drafts
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");
const reviewDir = join(root, "content-review");
const args = process.argv.slice(2);
const forceVerse = args.includes("--verse") ? args[args.indexOf("--verse") + 1] : null;
const apply = args.includes("--apply");

const index = JSON.parse(readFileSync(join(dataDir, "index.json"), "utf8"));

// ---------- schema ----------
const draftSchema = z.object({
  themes: z.array(z.string().min(2)).min(2).max(6),
  emotions: z.array(z.string().min(2)).min(1).max(4),
  life_situations: z.array(z.string().min(6)).min(6).max(12),
  example_hi: z.string().min(40).max(400),
  action_step_hi: z.string().min(15).max(160),
});

type Draft = z.infer<typeof draftSchema>;

const SYSTEM_PROMPT = `तुम श्रीमद्भगवद्गीता के ज्ञान से जुड़े एक सावधान संपादक हो।
तुम्हें एक श्लोक का प्रामाणिक पाठ और उसका हिन्दी अर्थ दिया जाएगा — पाठ को कभी बदलना नहीं है, नया श्लोक बनाना नहीं है।
केवल नीचे दिए JSON फ़ॉर्मैट में उत्तर दो (कोई मार्कडाउन, कोई अतिरिक्त टेक्स्ट नहीं):
{
  "themes": ["impermanence", "..."],
  "emotions": ["anxiety", "..."],
  "life_situations": ["result ka tension hai", "..."],
  "example_hi": "आज की ज़िंदगी से एक संक्षिप्त, स्पष्ट उदाहरण (2-3 वाक्य)।",
  "action_step_hi": "आज के लिए एक छोटा, व्यावहारिक कदम।"
}
नियम:
- themes/emotions अंग्रेज़ी lowercase में (impermanence, karma, anger, grief, anxiety...)।
- life_situations हिंग्लिश में वे वाक्य हों जो लोग सच में टाइप करते हैं (6-12)।
- example_hi/action_step_hi शुद्ध हिन्दी में; कोई चमत्कार, चिकित्सा या कानूनी दावा नहीं।`;

function needsWork(verse: Record<string, unknown>): boolean {
  const missing =
    !Array.isArray(verse.themes) ||
    !Array.isArray(verse.emotions) ||
    !Array.isArray(verse.life_situations) ||
    !verse.example_hi ||
    !verse.action_step_hi;
  return Boolean(missing);
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("no JSON object in response");
  return JSON.parse(text.slice(start, end + 1));
}

async function draftVerse(
  zai: Awaited<ReturnType<typeof ZAI.create>>,
  verse: Record<string, unknown>
): Promise<{ draft: Draft | null; issues: string[] }> {
  const prompt = `श्लोक ${verse.id} (अध्याय ${verse.chapter}, श्लोक ${verse.verse})
संस्कृत: ${verse.sanskrit}
हिन्दी अर्थ: ${verse.hindi}
वक्ता: ${verse.speaker}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const completion = await zai.chat.completions.create({
        messages: [
          { role: "assistant", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        thinking: { type: "disabled" },
      });
      const raw = completion.choices[0]?.message?.content ?? "";
      const parsed = draftSchema.safeParse(extractJson(raw));
      if (parsed.success) {
        return { draft: parsed.data, issues: [] };
      }
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
      if (attempt === 2) return { draft: null, issues };
    } catch (err) {
      if (attempt === 2) {
        return { draft: null, issues: [err instanceof Error ? err.message : "llm error"] };
      }
    }
  }
  return { draft: null, issues: ["unreachable"] };
}

// ---------- main ----------
async function main() {
  mkdirSync(reviewDir, { recursive: true });

  if (apply) {
    let applied = 0;
    for (const meta of index.chapters) {
      if (!meta.available) continue;
      const draftPath = join(reviewDir, `${meta.file}.draft.json`);
      if (!existsSync(draftPath)) continue;
      const drafts = JSON.parse(readFileSync(draftPath, "utf8")) as Record<string, Draft>;
      const chapterPath = join(dataDir, meta.file);
      const chapter = JSON.parse(readFileSync(chapterPath, "utf8"));
      for (const verse of chapter.verses) {
        const draft = drafts[verse.id];
        if (!draft) continue;
        verse.themes = draft.themes;
        verse.emotions = draft.emotions;
        verse.life_situations = draft.life_situations;
        verse.example_hi = draft.example_hi;
        verse.action_step_hi = draft.action_step_hi;
        applied += 1;
      }
      writeFileSync(chapterPath, `${JSON.stringify(chapter, null, 2)}\n`, "utf8");
    }
    console.log(`Applied ${applied} draft(s). Run scripts/build-content-index.mjs next.`);
    return;
  }

  const zai = await ZAI.create();
  const rows: string[] = ["verse_id,field,draft,status,issues"];
  let drafted = 0;
  let skipped = 0;
  const draftsByFile: Record<string, Record<string, Draft>> = {};

  for (const meta of index.chapters) {
    if (!meta.available) continue;
    const chapter = JSON.parse(readFileSync(join(dataDir, meta.file), "utf8"));
    for (const verse of chapter.verses) {
      if (!forceVerse && !needsWork(verse)) {
        skipped += 1;
        continue;
      }
      if (forceVerse && verse.id !== forceVerse) continue;

      console.log(`Drafting ${verse.id}…`);
      const { draft, issues } = await draftVerse(zai, verse as Record<string, unknown>);
      const status = draft ? "ok" : "rejected";

      rows.push(`${verse.id},themes,${draft ? `"${draft.themes.join(" | ")}"` : ""},${status},${issues.join(" ")}`);
      rows.push(`${verse.id},emotions,${draft ? `"${draft.emotions.join(" | ")}"` : ""},${status},${issues.join(" ")}`);
      rows.push(`${verse.id},life_situations,${draft ? `"${draft.life_situations.join(" | ")}"` : ""},${status},${issues.join(" ")}`);
      rows.push(`${verse.id},example_hi,${draft ? `"${draft.example_hi.replace(/"/g, "'")}"` : ""},${status},${issues.join(" ")}`);
      rows.push(`${verse.id},action_step_hi,${draft ? `"${draft.action_step_hi.replace(/"/g, "'")}"` : ""},${status},${issues.join(" ")}`);

      if (draft) {
        draftsByFile[meta.file] = draftsByFile[meta.file] ?? {};
        draftsByFile[meta.file][verse.id] = draft;
        drafted += 1;
      }
    }
  }

  for (const [file, map] of Object.entries(draftsByFile)) {
    writeFileSync(join(reviewDir, `${file}.draft.json`), `${JSON.stringify(map, null, 2)}\n`, "utf8");
  }
  writeFileSync(join(reviewDir, "review.csv"), `${rows.join("\n")}\n`, "utf8");

  console.log(`\nVerses skipped (metadata complete): ${skipped}`);
  console.log(`Verses drafted: ${drafted}`);
  console.log(`Review CSV: content-review/review.csv`);
  console.log(`Apply with: bun run scripts/generate-metadata.mjs --apply`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
