/**
 * Clean-room meaning pipeline v2 (FIX PASS 2.5, Task 2).
 *
 * Generator input = Devanagari verse text + chapter.verse + speaker + the
 * PUBLIC-DOMAIN reference translation (Telang 1882). The pipeline never shows
 * dataset translations, word meanings or the dataset transliteration to the
 * generator (isolation: scripts/lib/cleanverse.ts, tested by
 * scripts/cleanroom-test.ts — the PD reference is the ONLY extra input).
 *
 * Per verse (zod-validated JSON):
 *   meaning_hi (<=40 words, 1-2 sentences), meaning_en (<=35 words),
 *   key_terms[{sa,hi,en}] (<=5; sa must occur in the verse text — non-occurring
 *   entries are dropped), uncertain[].
 *
 * Gates:
 *   1. similarity vs restricted translations (scripts/lib/similarity.ts,
 *      thresholds: >=7-word run or 4-gram Jaccard >= 0.25) — on flag, ONE
 *      paraphrase regeneration without ever showing the restricted text;
 *      still flagged -> needs_review.   [unchanged from v1]
 *   2. anchor check (deterministic, lib/gates.ts): every key_term gloss must
 *      be reflected in meaning_hi / meaning_en (stem matching).
 *   3. Hindi vocabulary check (deterministic, lib/gates.ts + lib/hinvocab.ts):
 *      meaning_hi tokens missing from the reference vocabulary (restricted
 *      Hindi translations + app strings) flag "nonword?" — analysis only.
 *   4. fidelity judge: sees Sanskrit + PD reference + the new meaning ->
 *      {ok, errors[{type: mistranslation|omission|addition|grammar|nonword,
 *      span, note}]}. ANY non-grammar error -> needs_review. The judge MUST
 *      run on a DIFFERENT model family (JUDGE_BASE_URL/JUDGE_API_KEY/
 *      JUDGE_MODEL). When unset, NO record may pass fidelity:
 *      status needs_review, reason judge_unavailable.
 *   5. silent oracle: judge compares the new meaning with a restricted
 *      translation -> {same_gist}; false -> human review. Output never fed
 *      back into generation. Same judge-family rule.
 *   6. format validators: Devanagari vs Latin, word limits, no "undefined".
 *
 * Ops: checkpoint + resume (state file, default
 * content-review/meanings/state.json), concurrency <= 3, adaptive 429
 * backoff, temperature 0.2, max 2 generation attempts per verse.
 * Provider-agnostic via scripts/lib/llm.ts.
 *
 * Usage:
 *   bun scripts/gen-meanings.ts --priority curated
 *   bun scripts/gen-meanings.ts --ids 2.47,18.66 --force
 *   bun scripts/gen-meanings.ts --ids 2.47 --state=content-review/meanings/state-v2.json --csv=content-review/meanings-review-v2.json.csv
 *   bun scripts/gen-meanings.ts --apply-draft          # VERIFIED records only
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { toCleanVerse, withPdReference, type CleanVerse } from "./lib/cleanverse";
import { chatWithBackoff, extractJson, getJudgeLLM, getLLM, type LLMClient } from "./lib/llm";
import { anchorCheck, vocabGate } from "./lib/gates";
import { buildGenerationPrompt, SYSTEM_PROMPT } from "./lib/prompt";
import { checkSimilarity, loadRestrictedTexts, type RestrictedTexts } from "./lib/similarity";
import { toIAST } from "./transliterate";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");
const reviewDir = join(root, "content-review", "meanings");

// ---------- CLI ----------
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string, fallback = "") => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
  return v ?? args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
};
const pathValue = (name: string, fallback: string) => {
  const v = value(name, "");
  if (!v) return fallback;
  return isAbsolute(v) ? v : join(root, v);
};

const FORCE = flag("force");
const APPLY_DRAFT = flag("apply-draft");
const PRIORITY = value("priority", "");
const ID_LIST = value("ids", "");
const LIMIT = Number(value("limit", "0")) || 0;
const CONCURRENCY = Math.max(1, Number(process.env.GEN_CONCURRENCY ?? "3"));
const TEMPERATURE = 0.2;
const MAX_ATTEMPTS = Math.max(1, Number(process.env.GEN_MAX_ATTEMPTS ?? "2"));
const STATE_PATH = pathValue("state", join(reviewDir, "state.json"));
const PD_PATH = pathValue("pd", join(root, "content-source", "pd", "telang-1882.json"));
const reviewJsonPath = STATE_PATH.endsWith("-v2.json")
  ? join(root, "content-review", "meanings-review-v2.json")
  : join(root, "content-review", "meanings-review.json");
const CSV_PATH = pathValue(
  "csv",
  STATE_PATH.endsWith("-v2.json")
    ? join(root, "content-review", "meanings-review-v2.csv")
    : join(root, "content-review", "meanings-review.csv")
);

// ---------- zod schema ----------
const keyTermSchema = z.object({
  sa: z.string().min(1),
  hi: z.string().min(1),
  en: z.string().min(1),
});
const meaningSchema = z.object({
  meaning_hi: z.string().min(2),
  meaning_en: z.string().min(2),
  key_terms: z.array(keyTermSchema).max(5),
  uncertain: z.array(z.string()),
});

// ---------- priority pools ----------
const CURATED_IDS = [
  "2.14", "2.22", "2.47", "2.62", "2.63", "3.35",
  "4.7", "6.5", "6.35", "9.22", "11.32", "18.66",
];
// classic, widely-taught verses (app authors' selection)
const FAMOUS_IDS = [
  "1.1", "1.20", "2.11", "2.12", "2.13", "2.23", "2.31", "2.37", "2.40",
  "2.45", "2.48", "2.54", "2.55", "2.56", "2.61", "2.64", "2.66", "2.68",
  "2.70", "2.72", "3.8", "3.9", "3.19", "3.36", "3.42", "3.43", "4.8",
  "4.34", "4.39", "5.18", "5.29", "6.6", "6.16", "6.19", "6.26", "7.7",
  "7.14", "8.7", "9.2", "9.26", "9.27", "9.31", "10.20", "11.40", "11.54",
  "12.12", "12.13", "12.14", "12.15", "12.17", "13.3", "13.9", "14.26",
  "15.7", "16.1", "16.2", "16.21", "17.15", "18.46", "18.62", "18.65",
  "18.68", "18.73", "18.78",
];

function heroPool(): Set<string> {
  const hero = new Set<string>([...CURATED_IDS, ...FAMOUS_IDS]);
  try {
    const stories = JSON.parse(readFileSync(join(dataDir, "stories.json"), "utf8")) as {
      stories: { verse_ids: string[] }[];
    };
    for (const s of stories.stories) for (const id of s.verse_ids) hero.add(id);
  } catch {
    /* stories optional for the hero pool */
  }
  try {
    const top3 = JSON.parse(readFileSync(join(reviewDir, "top3-observed.json"), "utf8")) as string[];
    for (const id of top3) hero.add(id);
  } catch {
    /* regenerate with scripts/collect-top3.ts when missing */
  }
  return hero;
}

interface WorkItem {
  clean: CleanVerse;
  priority: "curated" | "hero" | "chapter";
}

interface PDReference {
  source: string;
  license_status: string;
  shipped: boolean;
  verses: { id: string; chapter: number; verse: number; sbe_id: string; text: string }[];
}

/** Load the PD reference; generation REQUIRES it (it is a generator input). */
function loadPdReference(): Map<string, string> {
  if (!existsSync(PD_PATH)) {
    console.error(
      `PD reference missing: ${PD_PATH}\nGenerator v2 REQUIRES the Telang 1882 reference as input.\nUpload it (see content-source/pd/README.md), run scripts/build-pd-reference.ts, then re-run.`
    );
    process.exit(1);
  }
  const pd = JSON.parse(readFileSync(PD_PATH, "utf8")) as PDReference;
  if (pd.license_status !== "pd" || pd.shipped !== false) {
    console.error("refusing: PD reference file must carry license_status='pd', shipped=false");
    process.exit(1);
  }
  const map = new Map<string, string>();
  for (const v of pd.verses) map.set(v.id, v.text);
  return map;
}

function buildWorklist(pd: Map<string, string>): WorkItem[] {
  const chapters: { verses: Record<string, unknown>[] }[] = [];
  for (let c = 1; c <= 18; c++) {
    const p = join(dataDir, `ch${String(c).padStart(2, "0")}.json`);
    if (!existsSync(p)) continue;
    chapters.push(JSON.parse(readFileSync(p, "utf8")));
  }
  const hero = heroPool();
  const idFilter = ID_LIST ? new Set(ID_LIST.split(",").map((s) => s.trim())) : null;

  const all: WorkItem[] = [];
  const missingPd: string[] = [];
  for (const ch of chapters) {
    for (const raw of ch.verses) {
      const id = String(raw.id);
      if (idFilter && !idFilter.has(id)) continue;
      const priority: WorkItem["priority"] = CURATED_IDS.includes(id)
        ? "curated"
        : hero.has(id)
          ? "hero"
          : "chapter";
      const pdRef = pd.get(id);
      if (!pdRef) {
        missingPd.push(id);
        continue;
      }
      all.push({ clean: withPdReference(toCleanVerse(raw), pdRef), priority });
    }
  }
  if (idFilter && missingPd.length > 0) {
    console.error(`PD reference missing for ${missingPd.length} requested verse(s): ${missingPd.slice(0, 10).join(", ")}`);
    process.exit(1);
  }
  const order = { curated: 0, hero: 1, chapter: 2 } as const;
  all.sort(
    (a, b) =>
      order[a.priority] - order[b.priority] ||
      a.clean.chapter - b.clean.chapter ||
      a.clean.verse - b.clean.verse
  );
  if (PRIORITY) {
    const wanted = PRIORITY === "all" ? null : PRIORITY;
    const filtered = wanted ? all.filter((w) => w.priority === wanted) : all;
    return LIMIT ? filtered.slice(0, LIMIT) : filtered;
  }
  return LIMIT ? all.slice(0, LIMIT) : all;
}

// ---------- judges (v2) ----------
const FIDELITY_SYSTEM = `You are a strict translation reviewer. You will see a Sanskrit verse (Devanagari), its public-domain English reference translation, and ONE proposed new meaning (Hindi or English). Judge ONLY whether the proposed meaning is faithful to what the Sanskrit says, using the reference as a sanity check.

Respond with ONLY JSON: {"ok":true|false,"errors":[{"type":"mistranslation|omission|addition|grammar|nonword","span":"the words affected","note":"short explanation"}]}
- mistranslation: a word/idea rendered with the wrong meaning (e.g. a verb read as a noun).
- omission: an important idea of the verse missing.
- addition: a claim the verse does not make.
- grammar: broken Hindi/English grammar or wrong gender/case.
- nonword: an invented or non-existent word.
"ok" is false only when there is at least one error.`;

const ORACLE_SYSTEM = `You compare two renderings of the same Sanskrit verse: a proposed new meaning and an existing published translation. Judge ONLY whether they convey the same overall gist of the verse.
Respond with ONLY JSON: {"same_gist":true|false}. true = same essential teaching; false = they differ in essential meaning.`;

// ---------- format validators (gate 6) ----------
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_ONLY_RE = /^[A-Za-z\u00C0-\u024F\s0-9\p{P}'’\-\u1E00-\u1EFF]*$/u;

interface FormatResult {
  ok: boolean;
  problems: string[];
  droppedTerms: string[];
}

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function validateFormat(parsed: z.infer<typeof meaningSchema>, verse: CleanVerse): FormatResult {
  const problems: string[] = [];
  const droppedTerms: string[] = [];
  if (!DEVANAGARI_RE.test(parsed.meaning_hi)) problems.push("meaning_hi has no Devanagari");
  if (!LATIN_ONLY_RE.test(parsed.meaning_en)) problems.push("meaning_en is not Latin-only");
  if (wordCount(parsed.meaning_hi) > 40) problems.push(`meaning_hi ${wordCount(parsed.meaning_hi)} words > 40`);
  if (wordCount(parsed.meaning_en) > 35) problems.push(`meaning_en ${wordCount(parsed.meaning_en)} words > 35`);
  if (parsed.meaning_hi.includes("undefined") || parsed.meaning_en.includes("undefined")) {
    problems.push("literal undefined in meaning");
  }
  // key_terms: every "sa" must occur in the verse text — drop the others
  const kept = parsed.key_terms.filter((t) => verse.sanskrit.includes(t.sa));
  for (const t of parsed.key_terms) {
    if (!verse.sanskrit.includes(t.sa)) droppedTerms.push(t.sa);
  }
  if (kept.length !== parsed.key_terms.length) parsed.key_terms = kept;
  return { ok: problems.length === 0, problems, droppedTerms };
}

// ---------- checkpoint ----------
interface JudgeError {
  type: "mistranslation" | "omission" | "addition" | "grammar" | "nonword" | string;
  span: string;
  note: string;
  lang?: "hi" | "en";
}

interface MeaningRecord {
  id: string;
  priority: "curated" | "hero" | "chapter";
  sanskrit: string;
  meaning_hi: string;
  meaning_en: string;
  key_terms: { sa: string; hi: string; en: string }[];
  uncertain: string[];
  attempts: number;
  regenerations: number;
  gates: {
    similarity: "pass" | "pass_after_regen" | "flagged";
    similarity_detail: string[];
    anchors: "pass" | "flagged";
    vocab: "pass" | "flagged";
    fidelity_hi: "ok" | "fail" | "error" | "judge_unavailable";
    fidelity_en: "ok" | "fail" | "error" | "judge_unavailable";
    oracle_hi: "same" | "different" | "error" | "judge_unavailable";
    oracle_en: "same" | "different" | "error" | "judge_unavailable";
  };
  flags: string[];
  fidelity_errors?: JudgeError[];
  status: "draft" | "needs_review" | "verified";
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  error?: string;
}

function loadState(statePath = STATE_PATH): { verses: Record<string, MeaningRecord> } {
  if (existsSync(statePath)) {
    try {
      return JSON.parse(readFileSync(statePath, "utf8"));
    } catch {
      /* corrupt state -> fresh */
    }
  }
  return { verses: {} };
}

function saveState(state: { verses: Record<string, MeaningRecord> }) {
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

// ---------- pacing ----------
let cooldownUntil = 0;
// FIX PASS 2.6 Task 2 rule: THREE CONSECUTIVE 429 events (no successful call
// in between) abort the run. Progress stays checkpointed after every verse;
// re-running the same command resumes. No workarounds, no scraping.
let consecutive429 = 0;
let abortReason: string | null = null;
function noteRateLimited() {
  cooldownUntil = Math.max(cooldownUntil, Date.now() + 45000);
  consecutive429 += 1;
  if (consecutive429 >= 3 && !abortReason) {
    abortReason = "3 consecutive 429 rate-limit events";
  }
}
let lastCallAt = 0;
async function pace() {
  const now = Date.now();
  const gap = Math.max(cooldownUntil - now, lastCallAt + 1500 - now);
  lastCallAt = now + Math.max(0, gap);
  if (gap > 0) await new Promise((r) => setTimeout(r, gap));
}

// ---------- judge calls ----------
type FidelityVerdict = "ok" | "fail" | "error" | "judge_unavailable";

async function judgeFidelity(
  judge: LLMClient | null,
  verse: CleanVerse,
  meaning: string,
  lang: "hi" | "en"
): Promise<{ verdict: FidelityVerdict; errors: JudgeError[] }> {
  if (!judge) return { verdict: "judge_unavailable", errors: [] };
  try {
    const label = lang === "hi" ? "Hindi" : "English";
    const raw = await chatWithBackoff(
      judge,
      [
        { role: "system", content: FIDELITY_SYSTEM },
        {
          role: "user",
          content: `Sanskrit verse ${verse.id}:\n${verse.sanskrit}\n\nPublic-domain reference (Telang 1882):\n${verse.pd_reference}\n\nProposed ${label} meaning:\n${meaning}\n\nJSON only.`,
        },
      ],
      0,
      { onRateLimit: noteRateLimited }
    );
    const parsed = extractJson(raw) as { ok?: boolean; errors?: JudgeError[] };
    const errors = Array.isArray(parsed.errors) ? parsed.errors : [];
    const nonGrammar = errors.filter((e) => e.type !== "grammar");
    // gate rule (FIX PASS 2.5): only grammar errors are tolerable —
    // any mistranslation/omission/addition/nonword fails the record
    return { verdict: parsed.ok === true && nonGrammar.length === 0 ? "ok" : "fail", errors };
  } catch {
    return { verdict: "error", errors: [] };
  }
}

type OracleVerdict = "same" | "different" | "error" | "judge_unavailable";

async function judgeOracle(
  judge: LLMClient | null,
  verse: CleanVerse,
  meaning: string,
  lang: "hi" | "en",
  restricted: RestrictedTexts
): Promise<OracleVerdict> {
  if (!judge) return "judge_unavailable";
  try {
    const want = lang === "hi" ? "Swami Ramsukhdas" : "Swami Sivananda";
    const candidates = restricted.byVerse.get(verse.id) ?? [];
    const primary = candidates.find((r) => r.translator === want) ?? candidates.find((r) => (lang === "hi" ? r.lang === "hindi" : r.lang === "english"));
    if (!primary) return "error";
    const raw = await chatWithBackoff(
      judge,
      [
        { role: "system", content: ORACLE_SYSTEM },
        {
          role: "user",
          content: `Sanskrit verse ${verse.id}:\n${verse.sanskrit}\n\nProposed new meaning:\n${meaning}\n\nExisting translation (${primary.translator}):\n${primary.text}\n\nJSON only.`,
        },
      ],
      0,
      { onRateLimit: noteRateLimited }
    );
    const parsed = extractJson(raw) as { same_gist?: boolean };
    return parsed.same_gist === true ? "same" : "different";
  } catch {
    return "error";
  }
}

// ---------- per-verse pipeline ----------
async function processVerse(
  llm: LLMClient,
  judge: LLMClient | null,
  restricted: RestrictedTexts,
  item: WorkItem,
  existing?: MeaningRecord
): Promise<MeaningRecord> {
  const v = item.clean;
  if (existing && !FORCE) return existing;

  // --- generation (max 2 attempts) ---
  let parsed: z.infer<typeof meaningSchema> | null = null;
  let attempts = 0;
  let lastError = "";
  while (attempts < MAX_ATTEMPTS && !parsed) {
    if (abortReason) break;
    attempts += 1;
    await pace();
    try {
      const raw = await chatWithBackoff(
        llm,
        [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildGenerationPrompt(v) },
        ],
        TEMPERATURE,
        { maxAttempts: 4, onRateLimit: noteRateLimited }
      );
      const candidate = extractJson(raw);
      const check = meaningSchema.safeParse(candidate);
      if (!check.success) {
        lastError = check.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
        continue;
      }
      const fmt = validateFormat(check.data, v);
      if (!fmt.ok) {
        lastError = fmt.problems.join("; ");
        continue;
      }
      parsed = check.data;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  if (!parsed) {
    return {
      id: v.id,
      priority: item.priority,
      sanskrit: v.sanskrit,
      meaning_hi: "",
      meaning_en: "",
      key_terms: [],
      uncertain: [],
      attempts,
      regenerations: 0,
      gates: {
        similarity: "flagged",
        similarity_detail: ["no valid generation"],
        anchors: "flagged",
        vocab: "flagged",
        fidelity_hi: "judge_unavailable",
        fidelity_en: "judge_unavailable",
        oracle_hi: "judge_unavailable",
        oracle_en: "judge_unavailable",
      },
      flags: ["no_generation"],
      status: "needs_review",
      error: lastError.slice(0, 200),
    };
  }

  // --- gate 1: similarity (regenerate ONCE on flag) ---
  let simHi = checkSimilarity(v.id, parsed.meaning_hi, "hi", restricted);
  let simEn = checkSimilarity(v.id, parsed.meaning_en, "en", restricted);
  let regenerations = 0;
  let similarity: MeaningRecord["gates"]["similarity"] = "pass";
  if (simHi.flagged || simEn.flagged) {
    regenerations = 1;
    try {
      await pace();
      const raw = await chatWithBackoff(
        llm,
        [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildGenerationPrompt(v, true) },
        ],
        TEMPERATURE,
        { maxAttempts: 4, onRateLimit: noteRateLimited }
      );
      const retry = meaningSchema.safeParse(extractJson(raw));
      if (retry.success) {
        const fmt = validateFormat(retry.data, v);
        if (fmt.ok) {
          const simHi2 = checkSimilarity(v.id, retry.data.meaning_hi, "hi", restricted);
          const simEn2 = checkSimilarity(v.id, retry.data.meaning_en, "en", restricted);
          if (simHi2.flagged || simEn2.flagged) {
            similarity = "flagged";
            simHi = simHi2;
            simEn = simEn2;
          } else {
            similarity = "pass_after_regen";
            parsed = retry.data;
            simHi = simHi2;
            simEn = simEn2;
          }
        } else {
          similarity = "flagged";
        }
      } else {
        similarity = "flagged";
      }
    } catch {
      similarity = "flagged";
    }
  }

  // --- gates 2+3: deterministic anchor + vocabulary checks ---
  const anchors = anchorCheck(parsed.key_terms, parsed.meaning_hi, parsed.meaning_en);
  const vocab = vocabGate(parsed.meaning_hi);

  // --- gate 4: fidelity judge (Sanskrit + PD reference + new meaning) ---
  const fidHi = await judgeFidelity(judge, v, parsed.meaning_hi, "hi");
  const fidEn = await judgeFidelity(judge, v, parsed.meaning_en, "en");

  // --- gate 5: silent oracle (output NEVER fed back into generation) ---
  const oracleHi = await judgeOracle(judge, v, parsed.meaning_hi, "hi", restricted);
  const oracleEn = await judgeOracle(judge, v, parsed.meaning_en, "en", restricted);

  // --- flags + status ---
  const flags: string[] = [];
  if (similarity === "flagged") flags.push("similarity");
  if (!anchors.pass) for (const f of anchors.failedTerms) flags.push(`anchor:${f.sa}:${f.lang}`);
  if (!vocab.pass) flags.push(`nonword?${vocab.unknown.join(",")}`);
  if (fidHi.verdict !== "ok") flags.push(`fidelity_hi:${fidHi.verdict}`);
  if (fidEn.verdict !== "ok") flags.push(`fidelity_en:${fidEn.verdict}`);
  if (fidHi.verdict === "judge_unavailable" || fidEn.verdict === "judge_unavailable") flags.push("judge_unavailable");
  if (oracleHi === "different") flags.push("oracle_hi:different");
  if (oracleEn === "different") flags.push("oracle_en:different");

  const judgeErrors: JudgeError[] = [];
  for (const e of fidHi.errors) judgeErrors.push({ type: e.type, span: e.span ?? "", note: e.note ?? "", lang: "hi" });
  for (const e of fidEn.errors) judgeErrors.push({ type: e.type, span: e.span ?? "", note: e.note ?? "", lang: "en" });

  return {
    id: v.id,
    priority: item.priority,
    sanskrit: v.sanskrit,
    meaning_hi: parsed.meaning_hi,
    meaning_en: parsed.meaning_en,
    key_terms: parsed.key_terms,
    uncertain: parsed.uncertain,
    attempts,
    regenerations,
    gates: {
      similarity,
      similarity_detail: [...simHi.reasons, ...simEn.reasons],
      anchors: anchors.pass ? "pass" : "flagged",
      vocab: vocab.pass ? "pass" : "flagged",
      fidelity_hi: fidHi.verdict,
      fidelity_en: fidEn.verdict,
      oracle_hi: oracleHi,
      oracle_en: oracleEn,
    },
    flags,
    ...(judgeErrors.length > 0 ? { fidelity_errors: judgeErrors } : {}),
    status: flags.length ? "needs_review" : "draft",
  };
}

// ---------- main ----------
async function main() {
  if (APPLY_DRAFT) {
    await applyDrafts();
    return;
  }

  const pdMap = loadPdReference();
  const worklist = buildWorklist(pdMap);
  console.log(`worklist: ${worklist.length} verses (priority filter: ${PRIORITY || "none"}, ids: ${ID_LIST || "all"})`);
  if (worklist.length === 0) {
    console.log("nothing to do");
    return;
  }

  const restricted = loadRestrictedTexts();
  console.log(`restricted translators loaded: ${restricted.translators.join(", ")}`);
  const llm = await getLLM();
  const judge = await getJudgeLLM();
  // any SUCCESSFUL call resets the 429 breaker (FIX PASS 2.6)
  const baseChat = llm.chat.bind(llm);
  llm.chat = async (messages, temperature) => {
    const out = await baseChat(messages, temperature);
    consecutive429 = 0;
    return out;
  };
  console.log(
    `generator: ${llm.name}  temperature=${TEMPERATURE}  concurrency=${CONCURRENCY}  max_attempts=${MAX_ATTEMPTS}\njudge: ${judge ? judge.name : "UNAVAILABLE — no record may pass fidelity (needs_review / judge_unavailable)"}`
  );

  const state = loadState();
  const pending = worklist.filter((w) => FORCE || !state.verses[w.clean.id]);
  console.log(`resume: ${worklist.length - pending.length} already done, ${pending.length} to run (state: ${STATE_PATH})`);

  let done = 0;
  async function worker() {
    while (true) {
      if (abortReason) return;
      const item = pending.shift();
      if (!item) return;
      const existing = state.verses[item.clean.id];
      const rec = await processVerse(llm, judge, restricted, item, existing);
      state.verses[item.clean.id] = rec;
      done += 1;
      saveState(state);
      console.log(
        `  [${done}/${pending.length + done}] ${rec.id} (${rec.priority}) status=${rec.status} sim=${rec.gates.similarity} anchors=${rec.gates.anchors} vocab=${rec.gates.vocab} fid=${rec.gates.fidelity_hi}/${rec.gates.fidelity_en} oracle=${rec.gates.oracle_hi}/${rec.gates.oracle_en}${rec.error ? " ERROR=" + rec.error.slice(0, 80) : ""}`
      );
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length || 1) }, worker));

  const counts = countGates(Object.values(state.verses));
  console.log("\n=== GATE SUMMARY ===");
  console.log(JSON.stringify(counts, null, 2));
  writeCsv(state);
  writeReviewJson(state, pdMap);
  console.log(`csv written: ${CSV_PATH}`);
  console.log(`review json written: ${reviewJsonPath}`);
  console.log(`\nreport tables (Task 0c rule — always script-computed): bun scripts/report-meanings.ts --state=${STATE_PATH.replace(root + "/", "")}`);

  if (abortReason) {
    const remaining = worklist.filter((w) => !state.verses[w.clean.id]).map((w) => w.clean.id);
    console.log(`\nSTOPPED: ${abortReason} — checkpoint saved; ${remaining.length} verse(s) remain: ${remaining.join(", ")}`);
    console.log("re-run the same command to resume from the checkpoint (no workaround, no scraping)");
    process.exitCode = 2;
  }
}

export function countGates(records: MeaningRecord[]) {
  return {
    total: records.length,
    draft: records.filter((r) => r.status === "draft").length,
    needs_review: records.filter((r) => r.status === "needs_review").length,
    sim_flagged: records.filter((r) => r.gates.similarity === "flagged").length,
    sim_regen: records.filter((r) => r.gates.similarity === "pass_after_regen").length,
    anchor_flagged: records.filter((r) => r.gates.anchors === "flagged").length,
    vocab_flagged: records.filter((r) => r.gates.vocab === "flagged").length,
    fidelity_fail: records.filter((r) => r.gates.fidelity_hi === "fail" || r.gates.fidelity_en === "fail").length,
    judge_unavailable: records.filter((r) => r.gates.fidelity_hi === "judge_unavailable" || r.gates.fidelity_en === "judge_unavailable").length,
    oracle_diff: records.filter((r) => r.gates.oracle_hi === "different" || r.gates.oracle_en === "different").length,
  };
}

function csvEscape(s: string): string {
  return `"${s.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

function writeCsv(state: { verses: Record<string, MeaningRecord> }) {
  const header =
    "id,priority,sanskrit,meaning_hi,meaning_en,key_terms,flags,reviewer,decision,hindi_final,english_final,notes";
  const rows: string[] = [header];
  for (const r of Object.values(state.verses).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }))) {
    rows.push(
      [
        r.id,
        r.priority,
        csvEscape(r.sanskrit),
        csvEscape(r.meaning_hi),
        csvEscape(r.meaning_en),
        csvEscape(r.key_terms.map((t) => `${t.sa}=${t.hi}/${t.en}`).join("; ")),
        csvEscape(r.flags.join("|")),
        "",
        "",
        "",
        "",
        r.uncertain.length ? csvEscape(`uncertain: ${r.uncertain.join("; ")}`) : "",
      ].join(",")
    );
  }
  writeFileSync(CSV_PATH, `${rows.join("\n")}\n`, "utf8");
}

/** Review JSON for tools/meaning-review.html (schema-driven: the field list is
 *  taken from the first record's keys). Carries the PD reference and the
 *  deterministic IAST so the offline reviewer sees every input in one place. */
function writeReviewJson(state: { verses: Record<string, MeaningRecord> }, pd?: Map<string, string>) {
  const records = Object.values(state.verses).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  const schema = records.length > 0 ? Object.keys(records[0]) : [];
  const out = {
    schema,
    state_file: STATE_PATH.replace(root + "/", ""),
    pd_source: "Telang 1882, SBE vol. 8 (public domain, generator input only)",
    generated_at: new Date().toISOString(),
    verses: records.map((r) => ({
      ...r,
      pd_reference: pd?.get(r.id) ?? "",
      translit_iast: toIAST(r.sanskrit),
    })),
  };
  writeFileSync(reviewJsonPath, `${JSON.stringify(out, null, 2)}\n`, "utf8");
}

/** --apply-draft: write VERIFIED meaning fields + translit_iast into public/data
 *  (FIX PASS 2.5 Task 0a). Draft / needs_review records NEVER touch release
 *  data — they stay in the state file + review CSV and enter the dev dataset
 *  through scripts/build-release-data.mjs. */
async function applyDrafts() {
  if (!existsSync(STATE_PATH)) {
    console.error(`no state file: ${STATE_PATH} — run the generator first`);
    process.exitCode = 1;
    return;
  }
  const state = loadState();
  let applied = 0;
  let heldBack = 0;
  for (let c = 1; c <= 18; c++) {
    const name = `ch${String(c).padStart(2, "0")}.json`;
    const p = join(dataDir, name);
    if (!existsSync(p)) continue;
    const ch = JSON.parse(readFileSync(p, "utf8"));
    let touched = false;
    for (const v of ch.verses) {
      const rec = state.verses[v.id];
      if (!rec || !rec.meaning_hi) continue;
      const ship = rec.status === "verified";
      if (!ship) {
        heldBack += 1;
        continue;
      }
      v.meaning_hi = rec.meaning_hi;
      v.meaning_en = rec.meaning_en;
      v.key_terms = rec.key_terms;
      v.meaning_status = "verified";
      v.meaning_reviewed_by = rec.reviewed_by ?? null;
      v.meaning_reviewed_at = rec.reviewed_at ?? null;
      if (v.translit_iast === undefined) {
        v.translit_iast = toIAST(String(v.sanskrit ?? ""));
      }
      touched = true;
      applied += 1;
    }
    if (touched) writeFileSync(p, `${JSON.stringify(ch, null, 2)}\n`, "utf8");
  }
  console.log(
    `applied ${applied} VERIFIED meaning records to public/data; ${heldBack} draft/needs_review record(s) held back — they live in ${STATE_PATH.replace(root + "/", "")} + review CSV and enter dev data via build-release-data.mjs`
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
