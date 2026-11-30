/**
 * PD ALIGNMENT AUDIT (FIX PASS 2.6, Task 3).
 *
 * telang-1882.json was reconstructed from OCR with heuristics, so this audit
 * verifies the verse-level alignment:
 *
 *   a) Deterministic (always runs):
 *      - len_ratio      en/sa word-count ratio vs the chapter median
 *                       (flag when < 0.35x or > 3x median) — swap/merge/splitdetector
 *      - short_text     english reference < 4 words (or empty)
 *      - short_sanskrit dataset Sanskrit < 2 words
 *      - footnote_leak  the pd-test LEAK signature regex + explicit footnote
 *                       patterns (^, footnote, pp./p. + page numbers, vide)
 *      - dup_adjacent   normalized text identical to the previous or next
 *                       verse of the same chapter (13.31/13.32 known)
 *      - listed         the leak-suspect regex hits + 16.24 (spec-mandated)
 *
 *   b) Judge shift test (ONLY when JUDGE_* is configured — a different model
 *      family). For verse n the judge sees the Sanskrit of n and THREE
 *      English candidates (n-1, n, n+1) in a seeded shuffled order, and picks
 *      which one translates the verse. Hero/pilot verses first, then the rest
 *      while quota lasts (--max-judge=N caps a run). Checkpointed in
 *      content-review/pd-alignment-state.json; stops after 3 consecutive 429s
 *      like the generator. Without JUDGE_* the shift test is SKIPPED — no
 *      judge-verified claim may be produced (FIX PASS 2.5 rule).
 *
 *   c) Outputs:
 *      content-review/pd-alignment.csv   (id, det_flags, judge_pick, verdict)
 *      + summary on stdout (% picked n, shifted verses, suspect list)
 *      + patches content-review/meanings-review*.json with a ref_alignment
 *        field per verse so tools/meaning-review.html can show it.
 *
 * Run: bun scripts/pd-alignment-audit.ts [--max-judge=50] [--state=path]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chatWithBackoff, extractJson, getJudgeLLM, type LLMClient, type ChatMessage } from "./lib/llm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PD_PATH = join(root, "content-source", "pd", "telang-1882.json");
const CSV_PATH = join(root, "content-review", "pd-alignment.csv");
const STATE_PATH = join(root, "content-review", "pd-alignment-state.json");
const REVIEW_JSONS = [
  join(root, "content-review", "meanings-review.json"),
  join(root, "content-review", "meanings-review-v2.json"),
];

const args = process.argv.slice(2);
const argValue = (name: string, fallback = "") => {
  const prefix = `--${name}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};
const MAX_JUDGE = Math.max(0, Number(argValue("max-judge", "50")) || 0);

interface PDVerse {
  id: string;
  chapter: number;
  verse: number;
  sbe_id: string;
  text: string;
}
interface VerseRow {
  id: string;
  sanskrit: string;
}
interface ShiftState {
  verses: Record<string, { pick: string; candidates: string[]; order: string; judged_at: string }>;
}

// Same leak signature set as scripts/pd-test.ts (single source of truth is the
// reconstruction audit; both must agree) + explicit footnote shapes.
const LEAK =
  /(Sankara|Sankaru|Nilakantha|Sr\u00eedhara|Sridhara|Sya\u1e47a|Manu VII|Bengali|Schlegel|Dhammapada|Sutta Nip\u00e2ta|cf\.|Cf\.|See p\.|infra|supra|commentators)/;
const FOOTNOTE = /(\^|\bfootnote\b|\bvide\b|\bpp\.\s*\d+|\bp\.\s*\d+\b|\bv\.l\.|\bMS\.|\bedition\b)/i;

// verses the FIX PASS 2.6 spec names explicitly for review (16.24); the
// leak-suspect set is whatever the deterministic regex hits — computed, not
// hand-copied, so the counts in reports always come from the data (Task 0c).
// 17.14 + 17.15: CONFIRMED SWAPPED by inspection (2.6 Task 5) — the PD text
// under 17.15 is the mental-austerity verse (dataset 17.14) and the PD text
// under 17.14 is the speech-austerity verse (dataset 17.15); the grounded v2
// pilot meaning for 17.15 therefore describes the wrong verse. The judge
// shift test (blocked: JUDGE_* unset) is the systematic detector for this
// class; these two are pre-flagged so no reviewer accepts them blind.
const SPEC_LISTED = new Set(["16.24", "17.14", "17.15"]);

function csvEscape(s: string): string {
  return `"${String(s).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, "");
}

function words(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

/** Deterministic seeded shuffle (mulberry32) so a re-run reproduces the order. */
function seededOrder(seed: string, n: number): number[] {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 1 | h);
    h = (h + Math.imul(h ^ (h >>> 7), 61 | h)) ^ h;
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

// ---------- 429 circuit breaker (same rule as gen-meanings) ----------
let consecutive429 = 0;
let abortReason: string | null = null;
function noteRateLimited() {
  consecutive429 += 1;
  if (consecutive429 >= 3 && !abortReason) {
    abortReason = "3 consecutive 429 rate-limit events";
  }
}

const SHIFT_SYSTEM = `You are checking whether an English translation is aligned to the correct Sanskrit verse. You will see ONE Sanskrit verse and THREE numbered English candidate translations, in arbitrary order. Decide which candidate actually translates THIS Sanskrit verse.
Respond with ONLY JSON: {"pick":"A|B|C"} where A/B/C is the number of the correct candidate.`;

async function judgeShift(
  judge: LLMClient,
  sanskrit: string,
  candidates: string[]
): Promise<{ pick: number; raw: string }> {
  const letters = ["A", "B", "C"];
  const body = candidates.map((c, i) => `${letters[i]}) ${c}`).join("\n\n");
  const messages: ChatMessage[] = [
    { role: "system", content: SHIFT_SYSTEM },
    {
      role: "user",
      content: `Sanskrit verse:\n${sanskrit}\n\nEnglish candidates:\n\n${body}\n\nJSON only.`,
    },
  ];
  const raw = await chatWithBackoff(judge, messages, 0, { onRateLimit: noteRateLimited });
  const parsed = extractJson(raw) as { pick?: string };
  const p = String(parsed.pick ?? "").trim().toUpperCase();
  const idx = letters.indexOf(p);
  return { pick: idx >= 0 ? idx : -1, raw: raw.slice(0, 120) };
}

async function main() {
  if (!existsSync(PD_PATH)) {
    console.error(`PD reference missing: ${PD_PATH}`);
    process.exit(1);
  }
  const pd = JSON.parse(readFileSync(PD_PATH, "utf8")) as {
    source: string;
    license_status: string;
    verses: PDVerse[];
  };
  const verses = [...pd.verses].sort(
    (a, b) => a.chapter - b.chapter || a.verse - b.verse
  );

  // dataset Sanskrit (active data mode) — the alignment target
  const { loadVerses } = await import("./lib/data");
  type Row = { id: string; sanskrit?: string };
  const rows = loadVerses<Row>().map((v) => ({ id: String((v as { id: string }).id), sanskrit: (v as { sanskrit?: string }).sanskrit }));
  const saById = new Map(rows.map((r) => [r.id, r.sanskrit ?? ""]));

  // ---- deterministic audit ----
  const ratiosByChapter = new Map<number, number[]>();
  const ratios = new Map<string, number>();
  for (const v of verses) {
    const sa = saById.get(v.id) ?? "";
    if (!sa) continue;
    const r = words(v.text) / Math.max(1, words(sa));
    ratios.set(v.id, r);
    const arr = ratiosByChapter.get(v.chapter) ?? [];
    arr.push(r);
    ratiosByChapter.set(v.chapter, arr);
  }

  const flagsById = new Map<string, string[]>();
  const dupIds = new Set<string>();
  for (let i = 0; i < verses.length; i++) {
    const v = verses[i];
    const flags: string[] = [];
    const sa = saById.get(v.id) ?? "";
    if (!sa) flags.push("id_missing_in_dataset");
    if (words(v.text) < 4) flags.push("short_text");
    if (sa && words(sa) < 2) flags.push("short_sanskrit");
    if (sa && ratios.has(v.id)) {
      const med = median(ratiosByChapter.get(v.chapter) ?? []);
      if (med > 0) {
        const r = ratios.get(v.id)!;
        if (r < med * 0.35 || r > med * 3) flags.push(`len_ratio(${r.toFixed(2)}vs${med.toFixed(2)})`);
      }
    }
    if (LEAK.test(v.text) || FOOTNOTE.test(v.text)) flags.push("footnote_leak");
    const norm = normalize(v.text);
    for (const j of [i - 1, i + 1]) {
      const nb = verses[j];
      if (!nb || nb.chapter !== v.chapter) continue;
      if (norm && norm === normalize(nb.text)) {
        flags.push(`dup_adjacent(${nb.id})`);
        dupIds.add(v.id);
      }
    }
    if (SPEC_LISTED.has(v.id)) flags.push("spec_listed");
    flagsById.set(v.id, flags);
  }

  const detSuspects = verses.filter((v) => (flagsById.get(v.id) ?? []).length > 0);
  console.log("=== PD ALIGNMENT AUDIT — deterministic ===");
  console.log(`verses checked: ${verses.length}`);
  const byType: Record<string, number> = {};
  for (const f of flagsById.values()) {
    for (const x of f) {
      const key = x.replace(/\(.*$/, "");
      byType[key] = (byType[key] ?? 0) + 1;
    }
  }
  console.log("flag counts:", JSON.stringify(byType));
  console.log(`deterministic suspects: ${detSuspects.length} -> ${detSuspects.map((v) => v.id).join(", ")}`);

  // ---- judge shift test (only with a configured judge family) ----
  const judge = await getJudgeLLM();
  const shiftState: ShiftState = existsSync(STATE_PATH)
    ? JSON.parse(readFileSync(STATE_PATH, "utf8"))
    : { verses: {} };
  const letters = ["A", "B", "C"];

  if (!judge) {
    console.log("\n=== SHIFT TEST: SKIPPED — JUDGE_* unset (no judge-verified claims allowed; FIX PASS 2.5 rule) ===");
  } else {
    console.log(`\n=== SHIFT TEST with judge: ${judge.name} (max-judge=${MAX_JUDGE}, checkpoint ${STATE_PATH.replace(root + "/", "")}) ===`);
    // hero/pilot first: pilot2 manifest ids + stories + top3, then the rest
    const heroIds = new Set<string>();
    try {
      const man = JSON.parse(readFileSync(join(root, "content-review", "meanings", "pilot2-manifest.json"), "utf8")) as {
        pilot_v1_ids: string[];
        new_ids: string[];
      };
      for (const id of [...man.pilot_v1_ids, ...man.new_ids]) heroIds.add(id);
    } catch { /* manifest optional */ }
    try {
      const stories = JSON.parse(readFileSync(join(root, "public", "data", "stories.json"), "utf8")) as {
        stories: { verse_ids: string[] }[];
      };
      for (const s of stories.stories) for (const id of s.verse_ids) heroIds.add(id);
    } catch { /* stories optional */ }
    try {
      const top3 = JSON.parse(readFileSync(join(root, "content-review", "meanings", "top3-observed.json"), "utf8")) as string[];
      for (const id of top3) heroIds.add(id);
    } catch { /* top3 optional */ }

    const queue = [...verses].sort((a, b) => {
      const ah = heroIds.has(a.id) ? 0 : 1;
      const bh = heroIds.has(b.id) ? 0 : 1;
      return ah - bh || a.chapter - b.chapter || a.verse - b.verse;
    });

    let judged = 0;
    for (const v of queue) {
      if (MAX_JUDGE && judged >= MAX_JUDGE) break;
      if (abortReason) break;
      if (shiftState.verses[v.id]) continue; // checkpointed
      const i = verses.findIndex((x) => x.id === v.id);
      const nbrs = [verses[i - 1], verses[i + 1]].filter(
        (x) => x && x.chapter === v.chapter
      );
      if (nbrs.length < 2) continue; // boundary verse — needs 3 candidates
      const sa = saById.get(v.id) ?? "";
      if (!sa) continue; // cannot judge alignment without the Sanskrit
      const order = seededOrder(v.id, 3);
      const candidates = [verses[i - 1].id, v.id, verses[i + 1].id];
      const shown = order.map((o) => verses.find((x) => x.id === candidates[o])!.text);
      try {
        const { pick } = await judgeShift(judge, sa, shown);
        if (pick < 0) continue; // unparseable — leave for a later run
        const pickedId = candidates[order[pick]];
        shiftState.verses[v.id] = {
          pick: pickedId,
          candidates,
          order: order.join(","),
          judged_at: new Date().toISOString(),
        };
        judged += 1;
        writeFileSync(STATE_PATH, JSON.stringify(shiftState, null, 2) + "\n");
        if (pickedId !== v.id) {
          console.log(`  SHIFT? ${v.id}: judge picked ${pickedId}`);
        }
      } catch (err) {
        noteRateLimited();
        if (abortReason) break;
        console.log(`  ${v.id}: judge error ${(err as Error).message.slice(0, 80)}`);
      }
    }
    console.log(`judged this run: ${judged} (checkpoint total: ${Object.keys(shiftState.verses).length})`);
  }

  // ---- verdict + CSV ----
  const judgedTotal = Object.keys(shiftState.verses).length;
  const pickedN = Object.entries(shiftState.verses).filter(([id, s]) => s.pick === id).length;
  const shifted = Object.entries(shiftState.verses)
    .filter(([id, s]) => s.pick !== id)
    .map(([id, s]) => `${id}->${s.pick}`);

  const header = "id,det_flags,judge_pick,verdict";
  const lines: string[] = [header];
  for (const v of verses) {
    const flags = flagsById.get(v.id) ?? [];
    const pick = shiftState.verses[v.id]?.pick ?? "";
    const suspect = flags.length > 0 || (pick !== "" && pick !== v.id);
    lines.push([v.id, csvEscape(flags.join("|")), pick, suspect ? "suspect" : "ok"].join(","));
  }
  writeFileSync(CSV_PATH, lines.join("\n") + "\n");

  const suspects = verses.filter((v) => {
    const pick = shiftState.verses[v.id]?.pick;
    return (flagsById.get(v.id) ?? []).length > 0 || (pick !== undefined && pick !== v.id);
  });

  console.log("\n=== SUMMARY ===");
  console.log(`csv written: ${CSV_PATH.replace(root + "/", "")}`);
  console.log(`deterministic suspects: ${detSuspects.length}/${verses.length}`);
  if (judge) {
    if (judgedTotal > 0) {
      console.log(`shift test: judged ${judgedTotal} verses — judge picked the correct verse n for ${pickedN}/${judgedTotal} (${((100 * pickedN) / judgedTotal).toFixed(1)}%)`);
      console.log(`shifted verses: ${shifted.length ? shifted.join(", ") : "(none)"}`);
    } else {
      console.log("shift test: no verses judged yet");
    }
  } else {
    console.log("shift test: SKIPPED (JUDGE_* unset) — % picked n requires a judge family");
  }
  console.log(`suspects (ok|suspect=suspect): ${suspects.length} -> ${suspects.map((v) => v.id).join(", ") || "(none)"}`);

  // ---- patch the review JSONs so the offline tool can show the flag ----
  let patched = 0;
  for (const p of REVIEW_JSONS) {
    if (!existsSync(p)) continue;
    const data = JSON.parse(readFileSync(p, "utf8")) as {
      verses: ({ id: string } & Record<string, unknown>)[];
    };
    for (const v of data.verses) {
      const flags = flagsById.get(v.id) ?? [];
      const pick = shiftState.verses[v.id]?.pick;
      const suspect = flags.length > 0 || (pick !== undefined && pick !== v.id);
      v.ref_alignment = {
        flags,
        verdict: suspect ? "suspect" : "ok",
        ...(pick !== undefined ? { judge_pick: pick } : {}),
      };
      patched += 1;
    }
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  }
  console.log(`ref_alignment patched into review JSONs (${patched} verse entries)`);

  if (abortReason) {
    console.log(`\nSTOPPED: ${abortReason} — checkpoint saved; re-run to resume`);
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
