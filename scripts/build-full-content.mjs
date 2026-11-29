#!/usr/bin/env bun
/**
 * PHASE 5 step A — Build base chapter files for ALL 18 chapters (701 shlokas,
 * Gita Press numbering) from the verified public-domain dataset in
 * content-source/. Verse text is NEVER generated here — only normalized.
 *
 * Output: content-source/base/ch01.json … ch18.json (NOT shipped until
 * scripts/apply-metadata.mjs runs).
 *
 * Run: bun run scripts/build-full-content.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "content-source");
const baseDir = join(srcDir, "base");
const publicData = join(root, "public", "data");

const DEV_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
const dev = (n) => String(n).replace(/[0-9]/g, (d) => DEV_DIGITS[Number(d)]);

const SOURCE_NOTE =
  "संस्कृत श्लोक व पदार्थ: bhagavadgita.io खुला डेटासेट (gita/gita, public domain); हिन्दी अनुवाद: स्वामी रामसुखदास (गीता प्रेस परम्परा); अंग्रेज़ी अनुवाद: स्वामी शिवानन्द।";

// ---------- chapter headers (titles standard; summaries factual, reviewable) ----------
const CHAPTERS = {
  1: { hi: "अर्जुन विषाद योग", en: "Arjuna Vishada Yoga", summary: "युद्धभूमि कुरुक्षेत्र में अर्जुन स्वजनों को सामने देखकर विषाद में डूब जाते हैं और युद्ध न करने की बात कहते हैं — गीता के पहले अध्याय की पृष्ठभूमि यही है।" },
  2: { hi: "सांख्य योग", en: "Sankhya Yoga", summary: "अर्जुन के विषाद के उत्तर में श्रीकृष्ण आत्मा के अमरत्व, कर्म के अधिकार, समत्व भाव और स्थितप्रज्ञ के लक्षण समझाते हैं।" },
  3: { hi: "कर्म योग", en: "Karma Yoga", summary: "श्रीकृष्ण समझाते हैं कि स्वभाव के अनुकूल निष्काम कर्म ही श्रेष्ठ है; संयम और परस्पर सहयोग से जीवन चलता है।" },
  4: { hi: "ज्ञान कर्म संन्यास योग", en: "Jnana Karma Sannyasa Yoga", summary: "कर्म के रहस्य, अवतार का उद्देश्य और ज्ञान से कर्मबंधन के क्षय की शिक्षा इस अध्याय में है।" },
  5: { hi: "कर्म संन्यास योग", en: "Karma Sannyasa Yoga", summary: "श्रीकृष्ण स्पष्ट करते हैं कि असंग के साथ कर्म करता हुआ व्यक्ति संन्यासी जैसा ही शुद्ध रहता है।" },
  6: { hi: "ध्यान योग", en: "Dhyana Yoga", summary: "मन के नियमन, ध्यान की विधि और अभ्यास-वैराग्य द्वारा आत्मनिग्रह का मार्ग बताया गया है।" },
  7: { hi: "ज्ञान विज्ञान योग", en: "Jnana Vijnana Yoga", summary: "श्रीकृष्ण अपनी माया और अपने स्वरूप का विज्ञान बताते हैं — विषय-आसक्ति के बंधन से मुक्ति का मार्ग।" },
  8: { hi: "अक्षर ब्रह्म योग", en: "Akshara Brahma Yoga", summary: "अंतिम क्षण के स्मरण, अक्षर ब्रह्म और भक्ति की दशा का विवरण इस अध्याय में है।" },
  9: { hi: "राजविद्या राजगुह्य योग", en: "Raja Vidya Raja Guhya Yoga", summary: "राजविद्या अर्थात श्रेष्ठ ज्ञान — समान दृष्टि, सरल भक्ति और संकट-मोक्ष की शिक्षा।" },
  10: { hi: "विभूति योग", en: "Vibhuti Yoga", summary: "श्रीकृष्ण स्वयं की दिव्य विभूतियाँ बताते हैं — सब भलाई और शक्ति उन्हीं की जीवंत अभिव्यक्ति है।" },
  11: { hi: "विश्वरूप दर्शन योग", en: "Vishvarupa Darshana Yoga", summary: "अर्जुन के अनुरोध पर श्रीकृष्ण विश्वरूप दिखाते हैं — अपार रूप, काल की गति और शरण का निवेदन।" },
  12: { hi: "भक्ति योग", en: "Bhakti Yoga", summary: "सगुण और निर्गुण साधना में भक्ति को श्रेष्ठ बताया गया है; व्यापक भक्तिमान के गुण बताए गए हैं।" },
  13: { hi: "क्षेत्र क्षेत्रज्ञ विभाग योग", en: "Kshetra Kshetrajna Vibhaga Yoga", summary: "शरीर (क्षेत्र) और आत्मा (क्षेत्रज्ञ) का भेद, प्रकृति-पुरुष और ज्ञान के साधन समझाए गए हैं।" },
  14: { hi: "गुणत्रय विभाग योग", en: "Gunatraya Vibhaga Yoga", summary: "सत्त्व, रजस और तमस — तीन गुणों का बंधन और उनसे ऊपर उठने का मार्ग बताया गया है।" },
  15: { hi: "पुरुषोत्तम योग", en: "Purushottama Yoga", summary: "वृक्ष के उल्टे रूपक से संसार को दर्शाकर क्षर और अक्षर से ऊपर पुरुषोत्तम की महिमा बताई गई है।" },
  16: { hi: "दैवासुर सम्पद्विभाग योग", en: "Daivasura Sampad Vibhaga Yoga", summary: "दैवी संपदा (क्षमा, अहिंसा, सत्य) और आसुरी संपदा (क्रोध, अहंकार, तृष्णा) के लक्षण बताए गए हैं।" },
  17: { hi: "श्रद्धात्रय विभाग योग", en: "Shraddhatraya Vibhaga Yoga", summary: "श्रद्धा के अनुसार यज्ञ, दान, तप और आहार — सत्त्विक, राजस और तामस तीन विभागों में विभक्त होते हैं।" },
  18: { hi: "मोक्ष संन्यास योग", en: "Moksha Sannyasa Yoga", summary: "सार-संग्रह का अध्याय — त्याग का रहस्य, स्वधर्म पर आस्था और 'सर्वधर्मान् परित्यज्य' की अंतिम शिक्षा।" },
};

const EXPECTED_TOTAL = 701;

// ---------- speaker detection ----------
const SPEAKER_KRISHNA = "श्रीकृष्ण";
const SPEAKER_ARJUNA = "अर्जुन";
const SPEAKER_SANJAYA = "संजय";
const SPEAKER_DHRT = "धृतराष्ट्र";

function detectSpeaker(text) {
  const firstLine = (text.split("\n")[0] || "").trim();
  if (/^धृतराष्ट्र\s*उवाच/.test(firstLine)) return SPEAKER_DHRT;
  if (/^संजय\s*उवाच|^सञ्जय\s*उवाच/.test(firstLine)) return SPEAKER_SANJAYA;
  if (/^अर्जुन\s*उवाच/.test(firstLine)) return SPEAKER_ARJUNA;
  if (/भगवानुवाच|भगवान्\s*उवाच/.test(firstLine)) return SPEAKER_KRISHNA;
  if (/^तमुवाच/.test(firstLine)) return SPEAKER_SANJAYA; // narration verse (2.10)
  return null;
}

function speakerFor(chapter, verse, text, prev) {
  const detected = detectSpeaker(text);
  if (detected) return detected;
  if (prev) return prev;
  if (chapter === 1) return SPEAKER_SANJAYA;
  return SPEAKER_KRISHNA;
}

// safety overrides (verified against the traditional text)
const SPEAKER_OVERRIDES = {
  "2.10": SPEAKER_SANJAYA,
  "11.52": SPEAKER_KRISHNA,
  "11.53": SPEAKER_KRISHNA,
  "11.54": SPEAKER_KRISHNA,
  "11.55": SPEAKER_KRISHNA,
};

// ---------- text normalizers ----------
function normalizeSanskrit(text, verseNo) {
  let t = text.replace(/\r/g, "");
  // strip trailing "।।c.v।।" / "||c.v||" marker, append "॥v॥"
  t = t.replace(/[।|]{2}\s*[0-9०-९]+(?:\.[0-9०-९]+)?\s*[।|]{2}\s*$/u, "");
  t = t.replace(/\n\s*\n/g, "\n").trim();
  return `${t}\n॥${dev(verseNo)}॥`;
}

function cleanHindi(s) {
  if (!s) return "";
  let t = s.replace(/\r/g, "");
  t = t.replace(/^\s*[।|]{1,2}\s*[0-9०-९]+(?:[.।][0-9०-९]+)?\s*[।|]{1,2}\s*/u, "");
  t = t.replace(/\([^)]*टिप्पणी[^)]*\)/gu, "");
  t = t.replace(/\n\s*/g, " ").replace(/\s{2,}/g, " ").trim();
  return t;
}

function cleanEnglish(s) {
  if (!s) return "";
  let t = s.replace(/\r/g, "").trim();
  t = t.replace(/^[0-9]+\.[0-9]+\s+/, "");
  t = t.replace(/\n\s*/g, " ").replace(/\s{2,}/g, " ").trim();
  return t;
}

const DEV_RE = /[\u0900-\u097F]/;

/** keep only roman lines of a transliteration (some dataset rows embed Devanagari) */
function cleanTranslit(t) {
  const lines = (t ?? "").split("\n").filter((ln) => ln.trim() && !DEV_RE.test(ln));
  return lines.join("\n").trim();
}

function parseWords(wordMeanings) {
  if (!wordMeanings) return [];
  const out = [];
  for (const part of wordMeanings.split(/;\s*/)) {
    const idx = part.indexOf("—");
    if (idx <= 0) continue;
    const w = part.slice(0, idx).trim();
    const m = part.slice(idx + 1).trim();
    if (w && m) out.push({ w, m });
  }
  return out;
}

// ---------- main ----------
async function main() {
  const versesSrc = JSON.parse(readFileSync(join(srcDir, "verse.json"), "utf8"));
  const translations = JSON.parse(readFileSync(join(srcDir, "translation.json"), "utf8"));

  const ram = new Map();
  const tej = new Map();
  const sivananda = new Map();
  for (const tr of translations) {
    if (tr.authorName === "Swami Ramsukhdas" && tr.lang === "hindi") ram.set(tr.verse_id, tr.description);
    if (tr.authorName === "Swami Tejomayananda" && tr.lang === "hindi") tej.set(tr.verse_id, tr.description);
    if (tr.authorName === "Swami Sivananda" && tr.lang === "english") sivananda.set(tr.verse_id, tr.description);
  }
  if (ram.size < 700 || sivananda.size < 700) {
    throw new Error(`translation coverage incomplete: hindi=${ram.size} english=${sivananda.size}`);
  }

  /** Ramsukhdas Hindi, falling back to Tejomayananda when the row is a placeholder */
  function hindiFor(id: number): string {
    const primary = cleanHindi(ram.get(id) ?? "");
    if (primary && !/No Translation/i.test(primary)) return primary;
    const fallback = cleanHindi(tej.get(id) ?? "");
    if (fallback && !/No Translation/i.test(fallback)) return fallback;
    return primary;
  }

  // existing hand-authored verses (12) — preserve their reviewed metadata
  const existing = new Map();
  for (let c = 1; c <= 18; c++) {
    const p = join(publicData, `ch${String(c).padStart(2, "0")}.json`);
    if (!existsSync(p)) continue;
    const ch = JSON.parse(readFileSync(p, "utf8"));
    for (const v of ch.verses) existing.set(v.id, v);
  }

  mkdirSync(baseDir, { recursive: true });

  // group dataset verses by chapter, in order
  const byChapter = new Map();
  for (const v of versesSrc) {
    const list = byChapter.get(v.chapter_number) ?? [];
    list.push(v);
    byChapter.set(v.chapter_number, list);
  }

  const counts = {};
  let total = 0;
  let prevSpeaker = null;

  for (let c = 1; c <= 18; c++) {
    const list = (byChapter.get(c) ?? []).sort((a, b) => a.verse_number - b.verse_number);
    const header = CHAPTERS[c];
    prevSpeaker = null; // reset per chapter

    const verses = list.map((v) => {
      const id = `${c}.${v.verse_number}`;
      const sanskrit = normalizeSanskrit(v.text, v.verse_number);
      const speaker = SPEAKER_OVERRIDES[id] ?? speakerFor(c, v.verse_number, v.text, prevSpeaker);
      prevSpeaker = speaker;

      const old = existing.get(id);
      const romanWm = (v.word_meanings ?? "").trim();
      const hasDevInWm = romanWm && DEV_RE.test(romanWm);
      const words = old && Array.isArray(old.words) && old.words.length > 0
        ? old.words
        : romanWm.includes("—")
          ? parseWords(romanWm)
          : [];
      const translitClean = cleanTranslit(v.transliteration);
      // dataset quirk (11.19): word_meanings holds roman translit, translit holds Devanagari
      const base = {
        id,
        chapter: c,
        verse: v.verse_number,
        speaker,
        sanskrit,
        translit: translitClean || (hasDevInWm ? "" : romanWm),
        // hand-authored Hindi word meanings kept for reviewed verses; dataset word meanings otherwise
        words,
        hindi: hindiFor(v.id),
        english: cleanEnglish(sivananda.get(v.id) ?? ""),
        context: old?.context ?? "",
        themes: old?.themes ?? [],
        emotions: old?.emotions ?? [],
        life_situations: old?.life_situations ?? [],
        example_hi: old?.example_hi ?? "",
        action_step_hi: old?.action_step_hi ?? "",
        example_en: old?.example_en ?? "",
        action_step_en: old?.action_step_en ?? "",
        related: old?.related ?? [],
        source_note: SOURCE_NOTE,
      };
      if (old && old.scene) base.scene = old.scene; // animation specs are hand-authored
      return base;
    });

    const out = {
      chapter: c,
      title_hi: header.hi,
      title_en: header.en,
      total_verses: verses.length,
      summary_hi: header.summary,
      verses,
    };
    writeFileSync(join(baseDir, `ch${String(c).padStart(2, "0")}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
    counts[c] = verses.length;
    total += verses.length;
  }

  console.log(`Base chapters written to content-source/base/ — ${total} verses`);
  for (const [c, n] of Object.entries(counts)) console.log(`  ch${c.padStart(2, " ")}: ${n} verses`);
  if (total !== EXPECTED_TOTAL) {
    throw new Error(`expected ${EXPECTED_TOTAL} verses, got ${total}`);
  }

  // sanity: speaker distribution
  const dist = {};
  for (const [c, n] of Object.entries(counts)) {
    const ch = JSON.parse(readFileSync(join(baseDir, `ch${String(c).padStart(2, "0")}.json`), "utf8"));
    const d = {};
    for (const v of ch.verses) d[v.speaker] = (d[v.speaker] ?? 0) + 1;
    dist[c] = d;
  }
  console.log("Speaker distribution:", JSON.stringify(dist));

  // sample checks
  const ch2 = JSON.parse(readFileSync(join(baseDir, "ch02.json"), "utf8"));
  const v247 = ch2.verses.find((v) => v.id === "2.47");
  console.log("\nSAMPLE 2.47:", JSON.stringify({ speaker: v247.speaker, sanskrit: v247.sanskrit, hindi: v247.hindi.slice(0, 80), english: v247.english.slice(0, 80), words: v247.words.length }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
