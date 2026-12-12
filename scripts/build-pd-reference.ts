/**
 * PD reference builder (FIX PASS 2.5, Task 1).
 *
 * Parses the Telang 1882 translation (Sacred Books of the East vol. 8) from
 * either source format, aligns it to the Gita Press numbering of the app
 * dataset (701 verses), validates it, and writes
 * content-source/pd/telang-1882.json — a dev-only generator input
 * (license_status "pd", shipped: false).
 *
 * Accepted sources:
 *   A) content-source/pd/sbe08_djvu.txt          (archive.org OCR text)
 *   B) content-source/pd/sbe0802.htm..sbe0819.htm (sacred-texts chapter pages)
 *
 * Alignment rules (documented, auto-detected):
 *   - chapter verse counts equal  -> 1:1 mapping
 *   - SBE count == GP count - 1   -> ONE SBE verse renders two GP verses
 *     ("merge"); the chapter-13 offset of the 35-vs-34 recension difference is
 *     the canonical case. The merge point is auto-detected and REPORTED.
 *   - SBE count == GP count + 1   -> two SBE verses render one GP verse
 *     ("split"), mirrored logic.
 *   - any other mismatch          -> hard FAIL with a per-chapter table.
 *
 * Spot checks enforced on the ALIGNED output: GP 2.22 matches /cloth|garment/i,
 * GP 6.16 matches /eat/i.
 *
 * Run: bun scripts/build-pd-reference.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PD_DIR = join(root, "content-source", "pd");
const OUT_PATH = join(PD_DIR, "telang-1882.json");
const SOURCE = "Telang 1882, SBE vol. 8";

/** Gita Press verse counts, read live from the app dataset (ground truth). */
function gpCounts(): number[] {
  const counts: number[] = [];
  for (let c = 1; c <= 18; c++) {
    const p = join(root, "public", "data", `ch${String(c).padStart(2, "0")}.json`);
    const ch = JSON.parse(readFileSync(p, "utf8")) as { verses: unknown[] };
    counts.push(ch.verses.length);
  }
  return counts;
}

interface SbeVerse {
  chapter: number;
  verse: number;
  text: string;
}

// ---------- format A: archive.org djvu text ----------
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII"];
const ROMAN_TO_NUM = new Map(ROMAN.map((r, i) => [r, i + 1]));

function parseDjvu(text: string): SbeVerse[] {
  // strip OCR page markers, footnote pages noise
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\[(Pg\s*\d+|Page\s*\d+)\]/gi, "").trim())
    .filter((l) => l.length > 0);

  // find chapter starts: a line that is exactly a roman numeral (optionally
  // followed by a heading), scanning forward; Bhagavadgita chapters only
  const starts: { chapter: number; line: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const bare = lines[i].replace(/[^A-Za-z.]/g, "").replace(/\.$/, "");
    if (ROMAN_TO_NUM.has(bare) && ROMAN_TO_NUM.get(bare)! <= 18) {
      const n = ROMAN_TO_NUM.get(bare)!;
      // disambiguate: chapter numerals of the Gita follow the "THE BHAGAVADGÎTÂ."
      // running head within 3 lines, or end the previous chapter's verse run
      const ctx = lines.slice(Math.max(0, i - 3), i + 3).join(" ").toUpperCase();
      if (/BHAGAVADG|BHAGAVAD-G|DHARMA|KAUSHEY|ARJUNA|SHEW|chapters?/i.test(ctx) || starts.length > 0) {
        if (!starts.some((s) => s.chapter === n)) starts.push({ chapter: n, line: i });
      }
    }
  }
  starts.sort((a, b) => a.line - b.line);

  const verses: SbeVerse[] = [];
  for (let s = 0; s < starts.length; s++) {
    const chapter = starts[s].chapter;
    const end = s + 1 < starts.length ? starts[s + 1].line : lines.length;
    // verse starts inside the chapter block
    const block = lines.slice(starts[s].line + 1, end);
    let current: { verse: number; parts: string[] } | null = null;
    for (const line of block) {
      const m = line.match(/^(?:p\.\s*\d+.*?)?(\d{1,2})[.]?\s+([A-Z“"].*)$/);
      // Telang prints verse numbers as "1. Arjuna said:" or "12. He who..."
      const m2 = line.match(/^(\d{1,2})\.\s+(.*)$/);
      const hit = m2 ?? (m && Number(m[1]) >= 1 && Number(m[1]) <= 80 ? m : null);
      if (hit) {
        const v = Number(hit[1]);
        if (current) verses.push({ chapter, verse: current.verse, text: current.parts.join(" ") });
        current = { verse: v, parts: [hit[2]] };
      } else if (current) {
        current.parts.push(line);
      }
    }
    if (current) verses.push({ chapter, verse: current.verse, text: current.parts.join(" ") });
  }
  // de-duplicate (OCR may repeat a verse across page breaks)
  const seen = new Set<string>();
  return verses.filter((v) => {
    const k = `${v.chapter}.${v.verse}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- format B: sacred-texts html pages ----------
function htmlToText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<a\s+name="fn[\s\S]*?<\/a>/gi, " ") // footnote anchors
    .replace(/<sup[\s\S]*?<\/sup>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;?/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/[ \t]+/g, " ");
}

function parseHtmlDir(dir: string): SbeVerse[] {
  const verses: SbeVerse[] = [];
  for (let c = 1; c <= 18; c++) {
    const file = join(dir, `sbe08${String(c + 1).padStart(2, "0")}.htm`); // sbe0802=ch1
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, "utf8");
    const text = htmlToText(raw);
    // sacred-texts prints footnotes in a separate block after the chapter;
    // cut at common footnote headings if present
    const cutIdx = text.search(/\bFootnotes\b|\bNotes\b\s*$/im);
    const body = cutIdx > 0 ? text.slice(0, cutIdx) : text;
    const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let current: { verse: number; parts: string[] } | null = null;
    for (const line of lines) {
      const m = line.match(/^(\d{1,2})\.\s+(.*)$/);
      if (m) {
        const v = Number(m[1]);
        if (v >= 1 && v <= 80) {
          if (current) verses.push({ chapter: c, verse: current.verse, text: current.parts.join(" ") });
          current = { verse: v, parts: [m[2]] };
          continue;
        }
      }
      if (current) current.parts.push(line);
    }
    if (current) verses.push({ chapter: c, verse: current.verse, text: current.parts.join(" ") });
  }
  return verses;
}

// ---------- alignment ----------
interface AlignedVerse {
  id: string;
  chapter: number;
  verse: number;
  sbe_id: string;
  text: string;
}

function align(sbe: SbeVerse[], gp: number[]): { verses: AlignedVerse[]; notes: string[]; ok: boolean } {
  const notes: string[] = [];
  const verses: AlignedVerse[] = [];
  let ok = true;

  for (let c = 1; c <= 18; c++) {
    const theirs = sbe.filter((v) => v.chapter === c).sort((a, b) => a.verse - b.verse);
    const gpN = gp[c - 1];
    if (theirs.length === gpN) {
      for (let i = 0; i < gpN; i++) {
        verses.push({ id: `${c}.${i + 1}`, chapter: c, verse: i + 1, sbe_id: `${c}.${theirs[i].verse}`, text: theirs[i].text });
      }
      continue;
    }
    if (theirs.length === gpN - 1) {
      // one SBE verse renders two GP verses — detect the merge point: the SBE
      // verse whose translation is longest relative to its chapter (it renders
      // two shlokas). Report the decision explicitly.
      const wc = theirs.map((v) => v.text.split(/\s+/).length);
      const median = [...wc].sort((a, b) => a - b)[Math.floor(wc.length / 2)];
      let k = -1;
      let bestLen = 0;
      for (let i = 0; i < theirs.length; i++) {
        if (wc[i] > bestLen && wc[i] > median * 1.5) {
          bestLen = wc[i];
          k = i;
        }
      }
      if (k === -1) {
        // fallback: use the LONGEST verse as the merge point (documented
        // approximation when the length heuristic is inconclusive)
        k = wc.indexOf(Math.max(...wc));
        if (wc[k] <= median * 1.2) {
          notes.push(`ch${c}: SBE ${theirs.length} vs GP ${gpN} — no plausible merge point; mapping 1:1 by position`);
          ok = false;
          for (const t of theirs) verses.push({ id: `${c}.${t.verse}`, chapter: c, verse: t.verse, sbe_id: `${c}.${t.verse}`, text: t.text });
          continue;
        }
        notes.push(`ch${c}: merge point undetectable by ratio heuristic — using the longest verse (SBE ${c}.${theirs[k].verse}, ${wc[k]} words)`);
      }
      notes.push(`ch${c} offset: SBE ${c}.${theirs[k].verse} renders BOTH GP ${c}.${k + 1} and GP ${c}.${k + 2} (length ${wc[k]} > median ${median})`);
      let gpVerse = 1;
      for (let i = 0; i < theirs.length; i++) {
        verses.push({ id: `${c}.${gpVerse}`, chapter: c, verse: gpVerse, sbe_id: `${c}.${theirs[i].verse}`, text: theirs[i].text });
        gpVerse += 1;
        if (i === k) {
          verses.push({ id: `${c}.${gpVerse}`, chapter: c, verse: gpVerse, sbe_id: `${c}.${theirs[i].verse}`, text: theirs[i].text });
          gpVerse += 1;
        }
      }
      continue;
    }
    if (theirs.length === gpN + 1) {
      // two SBE verses render one GP verse — pick the SBE verse whose NEIGHBOUR
      // continuation heuristic applies: prefer a very SHORT SBE verse (a split
      // fragment). Mirrors the merge logic.
      const wc = theirs.map((v) => v.text.split(/\s+/).length);
      const median = [...wc].sort((a, b) => a - b)[Math.floor(wc.length / 2)];
      let k = -1;
      let bestLen = Infinity;
      for (let i = 0; i < theirs.length - 1; i++) {
        if (wc[i] + wc[i + 1] < bestLen && wc[i] < median * 0.6) {
          bestLen = wc[i] + wc[i + 1];
          k = i;
        }
      }
      if (k === -1) {
        notes.push(`ch${c}: SBE ${theirs.length} vs GP ${gpN} — split point undetectable`);
        ok = false;
        for (let i = 0; i < gpN; i++) verses.push({ id: `${c}.${i + 1}`, chapter: c, verse: i + 1, sbe_id: `${c}.${theirs[i].verse}`, text: theirs[i].text });
        continue;
      }
      notes.push(`ch${c} offset: SBE ${c}.${theirs[k].verse} + ${c}.${theirs[k + 1].verse} TOGETHER render GP ${c}.${k + 1}`);
      let sbeIdx = 0;
      for (let i = 0; i < gpN; i++) {
        if (sbeIdx === k) {
          verses.push({ id: `${c}.${i + 1}`, chapter: c, verse: i + 1, sbe_id: `${c}.${theirs[sbeIdx].verse},${c}.${theirs[sbeIdx + 1].verse}`, text: `${theirs[sbeIdx].text} ${theirs[sbeIdx + 1].text}` });
          sbeIdx += 2;
        } else {
          verses.push({ id: `${c}.${i + 1}`, chapter: c, verse: i + 1, sbe_id: `${c}.${theirs[sbeIdx].verse}`, text: theirs[sbeIdx].text });
          sbeIdx += 1;
        }
      }
      continue;
    }
    notes.push(`ch${c}: UNRESOLVED — SBE has ${theirs.length} verses, GP expects ${gpN}`);
    ok = false;
    for (let i = 0; i < Math.min(theirs.length, gpN); i++) {
      verses.push({ id: `${c}.${i + 1}`, chapter: c, verse: i + 1, sbe_id: `${c}.${theirs[i].verse}`, text: theirs[i].text });
    }
  }
  return { verses, notes, ok };
}

// ---------- main ----------
function main() {
  console.log("=== PD REFERENCE BUILDER (Telang 1882, SBE vol. 8) ===");
  if (!existsSync(PD_DIR)) {
    console.error("content-source/pd/ missing");
    process.exitCode = 1;
    return;
  }
  const djvu = join(PD_DIR, "sbe08_djvu.txt");
  const recon = join(PD_DIR, "scan-ocr", "reconstructed.json");
  const sbe: SbeVerse[] = [];
  if (existsSync(djvu)) {
    console.log(`source: ${djvu}`);
    sbe.push(...parseDjvu(readFileSync(djvu, "utf8")));
  } else if (existsSync(recon)) {
    // format C: verse-level reconstruction from the Commons scan OCR
    // (tesseract block structure + google line text + recto-head anchors;
    // see content-source/pd/scan-ocr/README.md and reconstruction-report.md)
    const data = JSON.parse(readFileSync(recon, "utf8")) as {
      verses: { chapter: number; verse: number; text: string; confidence: string }[];
    };
    console.log(`source: ${recon} (format C — scan OCR reconstruction)`);
    for (const v of data.verses) {
      sbe.push({ chapter: v.chapter, verse: v.verse, text: v.text });
    }
    const conf = new Map<string, number>();
    for (const v of data.verses) conf.set(v.confidence, (conf.get(v.confidence) ?? 0) + 1);
    console.log(`  confidence: ${[...conf.entries()].map(([k, n]) => `${k}=${n}`).join(", ")}`);
  } else {
    const htmlFiles = readdirSync(PD_DIR).filter((f) => /^sbe08\d{2}\.htm(l)?$/i.test(f));
    if (htmlFiles.length === 0) {
      console.error("NO PD SOURCE FOUND. Upload content-source/pd/sbe08_djvu.txt or sbe0802.htm..sbe0819.htm, or run scripts/reconstruct-pd-verse-text.ts to build scan-ocr/reconstructed.json (see content-source/pd/README.md).");
      process.exitCode = 1;
      return;
    }
    console.log(`source: ${htmlFiles.length} sacred-texts HTML file(s)`);
    sbe.push(...parseHtmlDir(PD_DIR));
  }

  console.log(`parsed SBE verses: ${sbe.length}`);
  const perCh = new Map<number, number>();
  for (const v of sbe) perCh.set(v.chapter, (perCh.get(v.chapter) ?? 0) + 1);
  const gp = gpCounts();
  for (let c = 1; c <= 18; c++) {
    console.log(`  ch${String(c).padStart(2)}: SBE ${String(perCh.get(c) ?? 0).padStart(3)} | GP ${String(gp[c - 1]).padStart(3)}`);
  }

  const { verses, notes, ok } = align(sbe, gp);
  for (const n of notes) console.log(`  ${n}`);

  // hard validations
  const errors: string[] = [];
  if (verses.length !== 701) errors.push(`aligned verse count ${verses.length} != 701`);
  const byId = new Map(verses.map((v) => [v.id, v]));
  for (const [id, probe] of [
    ["2.22", /cloth|garment/i],
    ["6.16", /eat/i],
  ] as const) {
    const v = byId.get(id);
    if (!v) errors.push(`spot check ${id}: verse missing after alignment`);
    else if (!probe.test(v.text)) errors.push(`spot check ${id}: text does not match ${probe} — "${v.text.slice(0, 80)}"`);
  }
  for (const v of verses) {
    if (!v.text || v.text.trim().length < 10) errors.push(`verse ${v.id}: empty/near-empty PD text`);
  }
  if (!ok) errors.push("chapter alignment had unresolved offsets (see notes)");

  if (errors.length > 0) {
    console.error("\nVALIDATION FAILED:");
    for (const e of errors) console.error("  - " + e);
    console.error("telang-1882.json NOT written. Fix the parser/probes with the real source before shipping.");
    process.exitCode = 1;
    return;
  }

  const out = {
    source: SOURCE,
    license_status: "pd",
    shipped: false,
    role: "generator_input_and_reviewer_aid_only",
    note: "Public-domain reference translation (K. T. Telang, tr., The Bhagavadgita, SBE vol. 8, 1882). Generator input + independent check. The scan-derived reconstruction (format C) comes from the Wikimedia Commons scan of SBE vol. 8 (pages 43-137) via the WikimediaOCR service; raw OCR pages and the audit trail live in content-source/pd/scan-ocr/. This aligned JSON never ships in release data (shipped: false).",
    numbering: "aligned to Gita Press (701 verses)",
    alignment_notes: notes,
    verses: verses.map((v) => ({ id: v.id, chapter: v.chapter, verse: v.verse, sbe_id: v.sbe_id, text: v.text.trim() })),
  };
  writeFileSync(OUT_PATH, `${JSON.stringify(out, null, 2)}\n`, "utf8");
  console.log(`\nwrote ${OUT_PATH} — ${verses.length} verses aligned to Gita Press numbering`);
}

main();
