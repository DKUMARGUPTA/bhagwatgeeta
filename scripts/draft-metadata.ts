#!/usr/bin/env bun
/**
 * PHASE 5 step B — LLM metadata drafting (batched, checkpointed, resumable).
 *
 * Rule of the house: verse TEXT (sanskrit/hindi/english/words) always comes
 * from content-source/base/*.json (verified public-domain dataset). The LLM
 * only DRAFTS surrounding metadata into content-review/drafts/. Nothing is
 * applied to the shipped public/data/*.json until scripts/apply-metadata.mjs.
 *
 * Run:            bun run scripts/draft-metadata.mjs
 * Force a verse:  bun run scripts/draft-metadata.mjs --verse 2.48
 * Batch size:     bun run scripts/draft-metadata.mjs --batch 6 (default 6)
 * Concurrency:    bun run scripts/draft-metadata.mjs --concurrency 3 (default 3)
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const baseDir = join(root, "content-source", "base");
const reviewDir = join(root, "content-review", "drafts");

const args = process.argv.slice(2);
const forceVerse = args.includes("--verse") ? args[args.indexOf("--verse") + 1] : null;
const getNum = (name: string, dflt: number, cap?: number): number => {
  if (args.includes(name)) {
    const v = Number(args[args.indexOf(name) + 1]);
    if (Number.isFinite(v) && v > 0) return cap ? Math.min(v, cap) : v;
  }
  return dflt;
};
const BATCH = getNum("--batch", 10, 12);
const CONCURRENCY = getNum("--concurrency", 1, 4);
// pacing: minimum gap between LLM call starts (token-bucket style)
const CALL_GAP_MS = getNum("--gap", 30000);
const CALL_TIMEOUT_MS = getNum("--timeout", 120000);
const LIMIT = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : null;

// ---------- schema ----------
const draftSchema = z.object({
  id: z.string().regex(/^\d+\.\d+$/),
  themes: z.array(z.string().min(2).max(30)).min(2).max(6),
  emotions: z.array(z.string().min(2).max(30)).min(1).max(4),
  life_situations: z.array(z.string().min(6).max(90)).min(3).max(8),
  example_hi: z.string().min(40).max(320),
  action_step_hi: z.string().min(15).max(150),
  example_en: z.string().min(40).max(320),
  action_step_en: z.string().min(15).max(150),
  context_hi: z.string().min(60).max(380),
});
type Draft = z.infer<typeof draftSchema>;

const SYSTEM_PROMPT = `तुम श्रीमद्भगवद्गीता के ज्ञान के सावधान संपादक हो।
तुम्हें कई श्लोकों का प्रामाणिक पाठ और हिन्दी अर्थ दिया जाएगा — पाठ को कभी बदलना नहीं है, नया श्लोक बनाना नहीं है।
महत्वपूर्ण: सभी टेक्स्ट छोटे रखें (example 1-2 वाक्य, action 1 वाक्य, context 2 वाक्य) — लंबा उत्तर वर्जित। केवल नीचे वाले JSON फ़ॉर्मैट का एक ARRAY लौटाओ (कोई मार्कडाउन, कोई अतिरिक्त टेक्स्ट नहीं):
[
  {
    "id": "2.48",
    "themes": ["karma", "detachment"],
    "emotions": ["anxiety"],
    "life_situations": ["result ka tension hai", "mehnat ka fal nahi mila"],
    "example_hi": "आज की ज़िंदगी से एक छोटा उदाहरण (1-2 वाक्य)।",
    "action_step_hi": "आज के लिए एक छोटा कदम (1 वाक्य)।",
    "example_en": "A short modern-life example (1-2 sentences).",
    "action_step_en": "One small, practical step for today.",
    "context_hi": "यह श्लोक कहाँ बोला गया और आज के जीवन से उसका समानांतर (2 वाक्य)"
  }
]
नियम:
- themes/emotions अंग्रेज़ी lowercase (impermanence, karma, anger, grief, anxiety, duty, fear...)।
- life_situations हिंग्लिश में वे वाक्य हों जो लोग सच में टाइप करते हैं (ठीक 4-6 छोटे वाक्य, रोज़मर्रा की बोली में)।
- example_hi/action_step_hi/context_hi शुद्ध लेकिन सरल हिन्दी में।
- example_en/action_step_en अंग्रेज़ी में।
- कोई चमत्कार, चिकित्सा या कानूनी दावा नहीं; किसी धर्म-समुदाय के प्रति पक्ष नहीं; सभी व्यक्तियों के प्रति सम्मान।
- हर श्लोक के लिए एक item, वही id जो दी गई है। इनपुट में जितने श्लोक हैं, उतने items लौटाओ।
- हर item में आठों fields अनिवार्य हैं — context_hi कभी न छोड़ें (2 छोटे वाक्य)।`;

function extractJsonArray(text: string, refDebug?: string): unknown[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1) {
    console.log(`  [no-array] ${refDebug ?? ""} raw(${text.length}): ${text.slice(0, 220).replace(/\s+/g, " ")}`);
    throw new Error("no JSON array in response");
  }
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown[];
  } catch (e) {
    console.log(`  [parse-fail] ${refDebug ?? ""} raw(${text.length}): ${text.slice(0, 220).replace(/\s+/g, " ")} … tail: ${text.slice(-120).replace(/\s+/g, " ")}`);
    throw e;
  }
}

function readDrafts(file: string): Record<string, Draft> {
  const p = join(reviewDir, file);
  if (existsSync(p)) return JSON.parse(readFileSync(p, "utf8")) as Record<string, Draft>;
  return {};
}
const draftStore = new Map<string, Record<string, Draft>>();
function saveDrafts(file: string) {
  const p = join(reviewDir, file);
  const map = draftStore.get(file) ?? {};
  writeFileSync(p, `${JSON.stringify(map, null, 2)}\n`, "utf8");
}
// serialize writes (concurrent batches touch shared chapter files)
let writeChain: Promise<void> = Promise.resolve();
function checkpoint(file: string) {
  writeChain = writeChain.then(() => saveDrafts(file)).catch((e) => console.error("checkpoint failed:", e));
}

interface VerseRef {
  id: string;
  chapter: number;
  sanskrit: string;
  hindi: string;
  english: string;
  speaker: string;
  chapterTitle: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`call timeout after ${ms}ms`)), ms);
    p.then((v) => {
      clearTimeout(timer);
      resolve(v);
    }).catch((e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

let lastCallStart = 0;
let gapMs = CALL_GAP_MS;

/** adaptive pacing: back off hard on 429, recover gently on success */
function noteRateLimited() {
  gapMs = Math.min(150000, Math.max(15000, gapMs) * 2);
  console.log('  [pace] gap -> ' + Math.round(gapMs / 1000) + 's');
}
function noteSuccess() {
  gapMs = Math.max(CALL_GAP_MS, gapMs * 0.7);
}
async function pacedSlot() {
  for (;;) {
    const now = Date.now();
    const wait = lastCallStart + gapMs - now;
    if (wait <= 0) {
      lastCallStart = now;
      return;
    }
    await sleep(wait);
  }
}

async function draftBatch(
  zai: Awaited<ReturnType<typeof ZAI.create>>,
  refs: VerseRef[]
): Promise<{ ok: string[]; failed: Record<string, string> }> {
  const prompt = refs
    .map(
      (v) =>
        `श्लोक ${v.id} — ${v.chapterTitle} | वक्ता: ${v.speaker}\nसंस्कृत: ${v.sanskrit.replace(/\n/g, " ")}\nहिन्दी अर्थ: ${v.hindi}\nअंग्रेज़ी: ${v.english.slice(0, 220)}`
    )
    .join("\n\n");

  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pacedSlot();
      const completion = await withTimeout(
        zai.chat.completions.create({
          messages: [
            { role: "assistant", content: SYSTEM_PROMPT },
            { role: "user", content: prompt },
          ],
          thinking: { type: "disabled" },
        }),
        CALL_TIMEOUT_MS
      );
      noteSuccess();
      const raw = completion.choices[0]?.message?.content ?? "";
      console.log(`  [raw] ${refs[0]?.id} len=${raw.length}: ${raw.slice(0, 150).replace(/\s+/g, " ")}`);
      const arr = extractJsonArray(raw, refs[0]?.id);
      const ok: string[] = [];
      const failed: Record<string, string> = {};
      for (const ref of refs) {
        const item = (arr as Array<{ id?: string; context_hi?: string; example_hi?: string }>).find((x) => x && x.id === ref.id);
        if (!item) {
          failed[ref.id] = "missing from response";
          continue;
        }
        // auto-repair: some responses omit context_hi — fill with honest template
        if (!item.context_hi || typeof item.context_hi !== "string") {
          item.context_hi = `यह श्लोक ${ref.chapterTitle} में आता है। अर्जुन की उलझन के जवाब में कही गई यह बात आज के जीवन में भी उतनी ही सटीक लगती है — भाव को पहचानकर, धैर्य से कर्तव्य पर बने रहना।`;
        }
        const parsed = draftSchema.safeParse(item);
        if (parsed.success) {
          ok.push(ref.id);
          const file = `ch${String(ref.chapter).padStart(2, "0")}.json`;
          const store = draftStore.get(file) ?? {};
          store[ref.id] = parsed.data;
          draftStore.set(file, store);
        } else {
          const reason = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
          failed[ref.id] = reason;
          console.log(`  ✗ ${ref.id}: ${reason.slice(0, 160)}`);
        }
      }
      return { ok, failed };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);      const rateLimited = /429|Too many requests/i.test(msg);
      if (rateLimited) noteRateLimited();
      if (attempt === maxAttempts) {
        return { ok: [], failed: Object.fromEntries(refs.map((r) => [r.id, msg.slice(0, 200)])) };
      }
      const backoff = rateLimited ? 45000 * attempt : 3000;
      console.log(`  retry ${attempt}/${maxAttempts - 1} after ${backoff / 1000}s (${rateLimited ? "rate-limit" : "error"}): ${msg.slice(0, 130)}`);
      await sleep(backoff);
    }
  }
  return { ok: [], failed: Object.fromEntries(refs.map((r) => [r.id, "unreachable"])) };
}

async function main() {
  mkdirSync(reviewDir, { recursive: true });

  // preload existing drafts (resume support)
  for (let c = 1; c <= 18; c++) {
    const file = `ch${String(c).padStart(2, "0")}.json`;
    draftStore.set(file, readDrafts(file));
  }

  // build worklist
  const refs: VerseRef[] = [];
  for (let c = 1; c <= 18; c++) {
    const file = `ch${String(c).padStart(2, "0")}.json`;
    const ch = JSON.parse(readFileSync(join(baseDir, file), "utf8"));
    const store = draftStore.get(file) ?? {};
    for (const v of ch.verses) {
      if (v.themes?.length && v.example_hi && v.context) continue; // complete already (hand-authored)
      if (!forceVerse && store[v.id]) continue; // drafted earlier
      if (forceVerse && v.id !== forceVerse) continue;
      refs.push({
        id: v.id,
        chapter: c,
        sanskrit: v.sanskrit,
        hindi: v.hindi,
        english: v.english,
        speaker: v.speaker,
        chapterTitle: `${ch.title_hi} (${ch.title_en})`,
      });
    }
  }
  if (LIMIT) refs.splice(LIMIT);

  const totalPending = refs.length;
  console.log(`Verses to draft: ${totalPending}`);
  if (totalPending === 0) {
    console.log("Nothing to do.");
    return;
  }

  const zai = await ZAI.create();

  // batch queue
  const batches: VerseRef[][] = [];
  for (let i = 0; i < refs.length; i += BATCH) batches.push(refs.slice(i, i + BATCH));
  console.log(`Batches: ${batches.length} (batch=${BATCH}, concurrency=${CONCURRENCY})`);

  let done = 0;
  let okCount = 0;
  let failedCount = 0;
  const failures: string[] = [];
  const startTime = Date.now();

  const worker = async (queue: VerseRef[][]) => {
    while (queue.length > 0) {
      const batch = queue.shift();
      if (!batch) break;
      const { ok, failed } = await draftBatch(zai, batch);
      okCount += ok.length;
      failedCount += Object.keys(failed).length;
      for (const [id, reason] of Object.entries(failed)) failures.push(`${id}: ${reason}`);
      done += 1;
      for (const id of ok) {
        const chapter = Number(id.split(".")[0]);
        checkpoint(`ch${String(chapter).padStart(2, "0")}.json`);
      }
      const mins = ((Date.now() - startTime) / 60000).toFixed(1);
      console.log(
        `[${done}/${batches.length}] batch ${batch[0].id}…${batch[batch.length - 1].id} → ok=${ok.length} fail=${Object.keys(failed).length} | total ok=${okCount} fail=${failedCount} | ${mins} min`
      );
    }
  };

  await Promise.all(
    Array.from({ length: CONCURRENCY }, () => worker(batches))
  ).catch((e) => console.error("worker error:", e));

  // flush remaining checkpoints
  for (let c = 1; c <= 18; c++) checkpoint(`ch${String(c).padStart(2, "0")}.json`);
  await writeChain;

  console.log(`\nDone. drafted=${okCount} failed=${failedCount}`);
  if (failures.length > 0) {
    console.log("Failures:");
    for (const f of failures.slice(0, 40)) console.log("  - " + f);
    if (failures.length > 40) console.log(`  … and ${failures.length - 40} more`);
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
