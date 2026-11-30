/**
 * Release gate checks (ADDENDUM v2 §4d). Run: bun scripts/release-check.ts
 * (npm: test:release). Also wired into `build-content-index.mjs --release`.
 *
 * Release data (public/data) must contain NO field whose provenance
 * license_status is restricted or unverified; index.json must carry honest
 * verification state, meta_status_counts, and no "public domain" claims.
 * The UI must render cleanly when translation/word meanings/transliteration
 * are absent — simulated here against the engine (no React needed).
 */
import { existsSync, readFileSync } from "node:fs";
import { VerseSearchIndex } from "../src/lib/gita/search";
import { composeMessage, type ChatSession } from "../src/lib/gita/composer";
import { meaningText, hasTranslit, hasWords } from "../src/lib/gita/verseText";
import { normalizeVerse } from "../src/lib/gita/verse";
import type { GitaIndex, GitaVerse, Synonyms, Templates } from "../src/lib/gita/types";
import type { Provenance } from "../src/lib/gita/types";

import synonyms from "../public/data/synonyms.json";
import templates from "../public/data/templates.json";
import stories from "../public/data/stories.json";

const errors: string[] = [];
const notes: string[] = [];

function check(ok: boolean, message: string) {
  if (!ok) errors.push(message);
}

// ---------- provenance ----------
const provPath = new URL("../public/data/provenance.json", import.meta.url);
check(existsSync(provPath), "public/data/provenance.json missing");
let provenance: Provenance | null = null;
if (existsSync(provPath)) {
  provenance = JSON.parse(readFileSync(provPath, "utf8")) as Provenance;
}

// ---------- index.json ----------
const index = JSON.parse(readFileSync(new URL("../public/data/index.json", import.meta.url), "utf8")) as GitaIndex;
check(index.verified === false, `index.verified must be false until editorial review (got ${String(index.verified)})`);
check(Boolean(index.meta_status_counts), "index.meta_status_counts missing");
const bannedClaim = /public domain|सार्वजनिक डोमेन/i;
for (const [field, value] of [
  ["source_attribution", index.source_attribution ?? ""],
  ["verification_note", index.verification_note ?? ""],
] as const) {
  check(!bannedClaim.test(value), `${field} must not claim "public domain" (facts only)`);
}

// ---------- chapters ----------
const verses: GitaVerse[] = [];
let total = 0;
const statusCounts = { curated: 0, draft: 0, fallback: 0 };
for (let c = 1; c <= 18; c++) {
  const p = new URL(`../public/data/ch${String(c).padStart(2, "0")}.json`, import.meta.url);
  if (!existsSync(p)) continue;
  const ch = JSON.parse(readFileSync(p, "utf8")) as { verses: Record<string, unknown>[] };
  for (const raw of ch.verses) {
    total += 1;
    const v = normalizeVerse(raw) as GitaVerse & Record<string, unknown>;
    verses.push(v);
    const status = (v.meta_status ?? "draft") as keyof typeof statusCounts;
    statusCounts[status] += 1;
    // unverified-license fields must be absent from release data
    for (const f of ["hindi", "english"]) {
      if (raw[f] !== undefined) {
        errors.push(`release verse ${v.id} still carries unverified field "${f}"`);
      }
    }
    check(v.meta_status !== undefined, `verse ${v.id} missing meta_status`);
    // no literal "undefined" anywhere in shipped strings
    for (const [k, val] of Object.entries(raw)) {
      if (typeof val === "string" && (val.includes("undefined") || val.trim() === "")) {
        if (k !== "example_en" && k !== "action_step_en") {
          errors.push(`verse ${v.id} field "${k}" is empty or contains "undefined"`);
        }
      }
    }
  }
}
check(total === 701, `expected 701 release verses, found ${total}`);
if (index.meta_status_counts) {
  check(
    index.meta_status_counts.curated === statusCounts.curated &&
      index.meta_status_counts.draft === statusCounts.draft &&
      index.meta_status_counts.fallback === statusCounts.fallback,
    `meta_status_counts mismatch: index=${JSON.stringify(index.meta_status_counts)} data=${JSON.stringify(statusCounts)}`
  );
}

// ---------- provenance coverage ----------
if (provenance) {
  const shippedClasses = Object.entries(provenance.classes).filter(([, cls]) => cls.shipped);
  for (const [name, cls] of shippedClasses) {
    check(
      cls.license_status !== "restricted" && cls.license_status !== "unverified",
      `shipped class "${name}" has license_status ${cls.license_status}`
    );
  }
  for (const [field, clsName] of Object.entries(provenance.verse_fields)) {
    const resolved = clsName === "meta_status" ? "meta_draft" : clsName;
    check(
      provenance.classes[resolved] !== undefined,
      `verse field "${field}" maps to unknown class "${resolved}"`
    );
  }
  check(
    provenance.numbering_edition?.total_verses === 701,
    "provenance numbering_edition.total_verses must be 701 (Gita Press)"
  );
}

// ---------- UI absence simulation (engine-level, no React) ----------
const chatVerses = verses.filter((v) => v.meta_status !== "fallback");
const search = new VerseSearchIndex(chatVerses);
const ctx = {
  lang: "hi" as const,
  templates: templates as unknown as Templates,
  synonyms: synonyms as unknown as Synonyms,
  stories: (stories as unknown as { stories: never[] }).stories,
  index: search,
};
const session = (): ChatSession => ({ verseId: null, emotion: null, domain: null, lastQuery: "" });

const sampleQueries = ["pariksha ka dar", "gussa control nahi hota", "akelapan", "jivan ka uddesya", "2.47"];
let composedVerses = 0;
for (const q of sampleQueries) {
  const msg = composeMessage(q, { ...ctx, session: session() });
  const shloka = msg.blocks.find((b) => b.kind === "shloka");
  const verse = shloka && "verse" in shloka ? shloka.verse : msg.meta.suggested[0] ?? verses[0];
  if (!verse) continue;
  composedVerses += 1;
  // every shipped verse must render meaning OR the neutral pending note
  const meaning = meaningText(verse, "hi");
  if (meaning === null) {
    check(
      verse.sanskrit.trim().length > 0,
      `verse ${verse.id}: no translation and no sanskrit — nothing to render`
    );
  }
  // example/action steps (app-original) must still be present in release
  check(
    typeof verse.example_hi === "string" && verse.example_hi.trim().length > 0,
    `verse ${verse.id}: example_hi missing in release data`
  );
  check(
    typeof verse.action_step_hi === "string" && verse.action_step_hi.trim().length > 0,
    `verse ${verse.id}: action_step_hi missing in release data`
  );
}
check(composedVerses >= 5, "UI absence simulation did not compose enough answers");

// translit/words stay in release (pd dataset fields) — sanity
check(hasTranslit(verses[0]), "translit should ship (pd)");
check(hasWords(verses[0]), "word meanings should ship (pd)");

// ---------- report ----------
console.log("=== RELEASE GATE ===");
for (const n of notes) console.log("  note: " + n);
if (errors.length === 0) {
  console.log(`  PASS — ${total} release verses, ${JSON.stringify(statusCounts)}, provenance OK, UI-absence OK`);
} else {
  console.log(`  FAIL — ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 40)) console.log("    - " + e);
  process.exitCode = 1;
}
