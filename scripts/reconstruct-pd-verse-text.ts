/**
 * PD verse-text reconstruction (FIX PASS 2.5, Task 1).
 *
 * Reconstructs verse-level paragraphs of the Telang 1882 Bhagavadgîtâ
 * translation from two OCR passes over the same scan
 * (content-source/pd/scan-ocr/pages/ = google engine text,
 *  content-source/pd/scan-ocr/pages-tess/ = tesseract engine text):
 *
 *   - tesseract emits BLANK LINES at layout block boundaries, which are the
 *     printed book's paragraph breaks (one paragraph per shloka translation)
 *     and the footnote-block separations;
 *   - the google pass supplies cleaner line text; per page we align its lines
 *     to the tesseract lines (LCS on normalized line prefixes) and transfer
 *     the block structure;
 *   - recto running heads ("CHAPTER II, 27.") are verse ANCHORS: the verse
 *     with that number is current at that page's top, which both validates
 *     the block assembly and fixes the SBE verse numbering;
 *   - footnote blocks (citation signals / note markers, clustered at page
 *     bottom) are stripped and dumped separately;
 *   - speaker-line blocks ("Sañgaya said:") attach to the following block.
 *
 * Output: content-source/pd/scan-ocr/reconstructed.json (format C input for
 * scripts/build-pd-reference.ts) + footnotes-dump.txt + reconstruction-report.md.
 *
 * Run: bun scripts/reconstruct-pd-verse-text.ts
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = join(root, "content-source", "pd", "scan-ocr");
const PAGES_GOOGLE = join(SCAN, "pages");
const PAGES_TESS = join(SCAN, "pages-tess");
const OUT_JSON = join(SCAN, "reconstructed.json");
const OUT_FOOT = join(SCAN, "footnotes-dump.txt");
const OUT_REPORT = join(SCAN, "reconstruction-report.md");
const WS_HTML = join(SCAN, "wikisource-proofread-reference.html");

// ---------------------------------------------------------------- helpers

const ROMAN: Record<string, number> = {
  I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17, XVIII: 18,
};

function unescapeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&c\./g, "&c.");
}

/** OCR numeral fixes for running heads: "CHAPTER 1, 44." -> ch1 v44 etc. */
function fixHeadNumeral(tok: string): string {
  return tok
    .replace(/\b1\b/g, "I")
    .replace(/,\s*II\b(?!\s*[IVX])/, ", 11")
    .replace(/,\s*I\b(?![IVX])/, ", 1")
    .replace(/,\s*IV\b(?![IVX])/, ", 4")
    .replace(/,\s*VI\b(?![IVX])/, ", 6");
}

interface Anchor { page: number; chapter: number; verse: number; raw: string }

/** Parse "CHAPTER <c>, <v>.[ <pagenum>]" running heads (with a verse number). */
function parseAnchorHead(lineRaw: string): { chapter: number; verse: number } | null {
  const line = fixHeadNumeral(lineRaw.trim());
  const m = line.match(/^\s*CHAPTER\s+([IVX1]+)\s*,\s*([0-9IVX\-]+)\b(.*)$/i);
  if (!m) return null;
  const rest = m[3].trim();
  if (rest && !/^[0-9ILOar\s.\-]*$/.test(rest)) return null; // trailing junk beyond a page number
  const cRaw = fixHeadNumeral(m[1].toUpperCase()).replace(/[^IVX]/g, "");
  const chapter = ROMAN[cRaw];
  if (!chapter) return null;
  const vTok = m[2].replace(/[^0-9]/g, "");
  let verse = Number(vTok);
  if (!verse) verse = ROMAN[m[2].toUpperCase()] ?? 0;
  if (!verse || verse < 1 || verse > 80) return null;
  return { chapter, verse };
}

function editDistanceLE(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  const d: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) d[i][0] = i;
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return d[a.length][b.length] <= max;
}

/** Parse "CHAPTER <c>." (no verse) — an in-body chapter start marker.
 * Tesseract garbles the heading font consistently ("Cuarrer I.", "Carter XIII."),
 * so match: C-word within distance 3 of "chapter" + roman numeral + period. */
function parseChapterMarker(line: string): number | null {
  const m = line.match(/^\s*([A-Za-z]{5,9})\s+([IVX]+)\s*\.\s*$/);
  if (!m) return null;
  const w = m[1].toLowerCase();
  if (!w.startsWith("c")) return null;
  // the printed headings are ALL-CAPS ("CHAPTER XIV."); lowercase hits are
  // prose references ("...as shown under chapter XIV.") and must not match.
  // fuzzy match (distance<=3) only applies to ALL-CAPS garbled headings.
  if (m[1] !== "CHAPTER" && m[1] !== m[1].toUpperCase()) return null;
  if (m[1] !== "CHAPTER" && !editDistanceLE(w, "chapter", 3)) return null;
  return ROMAN[m[2].toUpperCase()] ?? null;
}

const FOOT_SIG = /(Sankara|Sankaru|Nilakantha|N\u00eelaka|Sr\u00eedhara|Sridhara|Sridhar|Sya\u1e47a|Dhanapati|commentators|Manu VII|Manu VI|Bengali|Bh\u00e2gavata|Harivamsa|Vishnu|Sutta Nip|Dhammapada|Schlegel|Lassen|cf\.|Cf\.|See p\.|I\.\s?e\.|1\.\s?e\.|Scil\.|infra|supra|p\.\s*\d+|note\s*\d|comp\.|renders|occurs in|follows:|means,? according)/i;

/** Speaker formula block: "Sañgaya said:" / "The Deity said:" etc. */
const SPEAKER_RE = /^\s*(?:[A-ZÂÎĀÉÍ][a-zâîāàáṇḍṣṛûéíóúà-ÿ.'-]{1,20})\s+said\s*[:.]?\s*$|^\s*The\s+(?:blessed\s+)?(?:Lord|Deity)\s+said\s*[:.]?\s*$/i;

interface Block {
  lines: string[];
  text: string;
  kind: "head" | "foot" | "verse" | "speaker" | "chapter";
  gIdxs?: number[];
}

interface PageData {
  page: number;
  anchor: Anchor | null;   // recto page-top anchor (verse current at page top)
  blocks: Block[];         // classified blocks in order
  footLines: string[];     // footnote text lines (audit dump)
  alignRatio: number;
}

function normalizeKey(line: string): string {
  return line.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
}

/** LCS alignment of google lines onto tesseract lines; map[tessIdx] = gIdx. */
function keySimilar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 8 || b.length < 8) return false;
  return editDistanceLE(a, b, 3);
}

function alignLines(tessLines: string[], gLines: string[]): number[] {
  const n = tessLines.length, m = gLines.length;
  const tk = tessLines.map(normalizeKey);
  const gk = gLines.map(normalizeKey);
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = Math.max(
        dp[i - 1][j],
        dp[i][j - 1],
        dp[i - 1][j - 1] + (keySimilar(tk[i - 1], gk[j - 1]) ? 1 : 0),
      );
    }
  }
  const map: number[] = Array(n).fill(-1);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (keySimilar(tk[i - 1], gk[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) {
      map[i - 1] = j - 1; i--; j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return map;
}

function loadPages(): PageData[] {
  const out: PageData[] = [];
  for (let p = 43; p <= 137; p++) {
    const tessFile = join(PAGES_TESS, `p${p}.txt`);
    const gFile = join(PAGES_GOOGLE, `p${p}.txt`);
    if (!existsSync(tessFile) || !existsSync(gFile)) continue;
    const tessRaw = unescapeEntities(unescapeEntities(readFileSync(tessFile, "utf8")));
    const gRaw = readFileSync(gFile, "utf8");

    const tessBlocks = tessRaw
      .split(/\n\s*\n/)
      .map((b) => b.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
      .filter((b) => b.length > 0);
    const gLines = gRaw.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const tessLines = tessBlocks.flatMap((b) => b);
    const map = alignLines(tessLines, gLines);
    const matched = map.filter((x) => x >= 0).length;
    const alignRatio = tessLines.length ? matched / tessLines.length : 0;

    // recto anchors + chapter markers come from the GOOGLE pass (clean heads)
    let anchor: Anchor | null = null;
    const chapterMarkerLines = new Set<number>();
    for (let li = 0; li < Math.min(2, gLines.length); li++) {
      const h = parseAnchorHead(gLines[li]);
      if (h) { anchor = { page: p, ...h, raw: gLines[li] }; break; }
    }
    for (let li = 0; li < gLines.length; li++) {
      if (parseChapterMarker(gLines[li])) chapterMarkerLines.add(li);
    }
    // page-top head lines (running head + page number, incl. OCR garbles) are
    // stripped BEFORE block building — printed pages break at line boundaries,
    // so any short line in the first two positions is page furniture
    const headLineIdx = new Set<number>();
    for (let li = 0; li < Math.min(2, gLines.length); li++) {
      const l = gLines[li];
      if (chapterMarkerLines.has(li)) continue;
      const isSpeakerLine = /\bsaid\s*[:.]?\s*$/i.test(l);
      if (
        !isSpeakerLine &&
        (parseAnchorHead(l) ||
          /^BHAGAVADG/i.test(l) ||
          /^\d{1,3}$/.test(l) ||
          /^[ILO0]{2,4}$/.test(l) ||
          (l.length < 24 && /^\d{0,3}\s*[A-Za-z.,!\u00c2ÎTAHVDG]{0,20}$/.test(l)))
      ) {
        headLineIdx.add(li);
      }
    }
    const isHeadLine = (g: number) => headLineIdx.has(g);

    // rebuild blocks on the google text, following tesseract block boundaries.
    // Google pointer = matched google indices; unmatched google lines attach to
    // the nearest matched neighbour so nothing is duplicated or lost.
    const gToTess: number[] = Array(gLines.length).fill(-1);
    for (let ti = 0; ti < map.length; ti++) if (map[ti] >= 0) gToTess[map[ti]] = ti;
    const usedG = new Set<number>();
    for (const g of map) if (g >= 0) usedG.add(g);
    const blocks: Block[] = [];
    let giTess = 0;
    for (const tb of tessBlocks) {
      const lines: string[] = [];
      const gIdxs: number[] = [];
      for (let li = 0; li < tb.length && giTess < map.length; li++, giTess++) {
        const g = map[giTess];
        if (g >= 0 && g < gLines.length) {
          if (!isHeadLine(g)) { lines.push(gLines[g]); gIdxs.push(g); }
        } else lines.push(tb[li]);
      }
      if (lines.length) blocks.push({ lines, text: lines.join(" "), kind: "verse", gIdxs });
    }
    // unmatched google lines -> nearest matched block (by google index)
    for (let g = 0; g < gLines.length; g++) {
      if (usedG.has(g) || isHeadLine(g)) continue;
      // find the block whose matched range is nearest
      let best = -1, bestDist = Infinity;
      for (let bi = 0; bi < blocks.length; bi++) {
        const gIdxs = (blocks[bi] as Block & { gIdxs?: number[] }).gIdxs ?? [];
        if (!gIdxs.length) continue;
        const d = Math.min(...gIdxs.map((x) => Math.abs(x - g)));
        if (d < bestDist) { bestDist = d; best = bi; }
      }
      if (best >= 0) blocks[best].lines.push(gLines[g]);
      else blocks.push({ lines: [gLines[g]], text: gLines[g], kind: "verse" });
    }
    for (const b of blocks) {
      b.text = b.lines.join(" ");
    }

    // split any block containing a chapter-marker line (tesseract may merge
    // the heading with the following paragraph when spacing is tight)
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.kind !== "verse") continue;
      const gIdxsOf: number[] = b.gIdxs ?? [];
      for (let li = 0; li < b.lines.length; li++) {
        const g: number = gIdxsOf[li] ?? -1;
        const isMarker = (g >= 0 && chapterMarkerLines.has(g)) ||
          (b.lines[li].length < 40 && parseChapterMarker(b.lines[li]));
        if (isMarker) {
          const before = b.lines.slice(0, li);
          const after = b.lines.slice(li + 1);
          const mk: Block = { lines: [b.lines[li]], text: b.lines[li], kind: "chapter" };
          const repl: Block[] = [];
          if (before.length) repl.push({ lines: before, text: before.join(" "), kind: "verse" });
          repl.push(mk);
          if (after.length) repl.push({ lines: after, text: after.join(" "), kind: "verse" });
          blocks.splice(bi, 1, ...repl);
          bi += repl.length - 1;
          break;
        }
      }
    }
    // tesseract often merges the page-top head with the first body lines into
    // ONE block — split those so the body is not discarded as a head
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.kind !== "verse" || bi > 1) continue;
      let headLines = 0;
      for (const l of b.lines.slice(0, 3)) {
        if (parseAnchorHead(l) || parseChapterMarker(l) ||
            /^BHAGAVADG/i.test(l) || /^\d{1,3}$/.test(l) || /^[ILO0]{2,4}$/.test(l)) headLines++;
        else break;
      }
      if (headLines > 0 && headLines < b.lines.length) {
        const headPart = b.lines.slice(0, headLines);
        const bodyPart = b.lines.slice(headLines);
        const repl: Block[] = [
          { lines: headPart, text: headPart.join(" "), kind: "head" },
          { lines: bodyPart, text: bodyPart.join(" "), kind: "verse" },
        ];
        blocks.splice(bi, 1, ...repl);
      }
    }
    // classify blocks
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.kind === "chapter") continue;
      if (anchor && bi <= 1 && b.text.includes(anchor.raw)) { b.kind = "head"; continue; }
      const joined = b.text;
      if (
        (/^BHAGAVADG/i.test(joined) && b.text.length < 40) ||
        /^\d{1,3}$/.test(joined) ||
        /^[ILO0]{2,4}$/.test(joined) ||
        (/^\d{1,3}\s+BHAGAVADG/i.test(joined) && b.text.length < 40) ||
        (/^\d{1,3}\s+[A-Z]{4,}/.test(joined) && b.text.length < 40)
      ) {
        b.kind = "head";
        continue;
      }
      if (SPEAKER_RE.test(joined)) {
        b.kind = "speaker";
        continue;
      }
    }
    for (const b of blocks) b.gIdxs = undefined;
    // footnote classification: global scan (tesseract reading order is not
    // always page-bottom-ordered). A verse-kind block is a footnote when it
    // starts with a note marker, or carries a citation signal while short
    // (body prose never cites commentators or page numbers).
    const footLines: string[] = [];
    let seenBody = false;
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.kind !== "verse") { if (b.kind === "speaker") seenBody = true; continue; }
      const text = b.text;
      const noteMarker = /^\s*[\*\+\d\u00b9\u00b2\u00b3\u2070-\u209f]{1,2}[\s.,]+[A-Za-z]/.test(text);
      const looksFoot = noteMarker || (FOOT_SIG.test(text) && text.length < 400);
      if (looksFoot && seenBody) {
        footLines.push(...b.lines);
        blocks.splice(bi, 1);
        bi--;
      } else {
        seenBody = true;
      }
    }

    out.push({ page: p, anchor, blocks, footLines, alignRatio });
  }
  if (process.env.PD_DEBUG) {
    for (const pg of out) {
      console.error(`p${pg.page} anchor=${pg.anchor ? `c${pg.anchor.chapter}v${pg.anchor.verse}` : "-"} blocks: ${pg.blocks.map((b) => `${b.kind[0]}${b.kind === "verse" ? b.text.length : ""}`).join(" ")} foot=${pg.footLines.length}L align=${pg.alignRatio.toFixed(2)}`);
    }
  }
  return out;
}

// ------------------------------------------------------------- sanskrit prior

function sanskritLengths(): { byChapter: Record<number, number[]>; gpCounts: number[] } {
  const byChapter: Record<number, number[]> = {};
  const gpCounts: number[] = [];
  for (let c = 1; c <= 18; c++) {
    const p = join(root, "public", "data", `ch${String(c).padStart(2, "0")}.json`);
    const ch = JSON.parse(readFileSync(p, "utf8")) as { verses: { sanskrit: string }[] };
    byChapter[c] = ch.verses.map((v) => (v.sanskrit ?? "").length);
    gpCounts.push(ch.verses.length);
  }
  return { byChapter, gpCounts };
}

// ---------------------------------------------------------------- assembly

interface VerseOut {
  chapter: number;
  verse: number;
  text: string;
  confidence: "anchor" | "speaker" | "block" | "heuristic";
  source_pages: string;
}

interface Assembled {
  chapter: number;
  text: string;
  pageTopOffsets: { page: number; offset: number }[];
}

function assemble(pages: PageData[]): { chapters: Assembled[]; verses: VerseOut[]; logs: string[] } {
  const logs: string[] = [];
  const chapters: Assembled[] = [];
  const verses: VerseOut[] = [];
  let cur: Assembled | null = null;
  let curChapter = 0;
  let open: { startOffset: number; page: number; speakerOpen: boolean } | null = null;

  const startChapter = (c: number) => {
    cur = { chapter: c, text: "", pageTopOffsets: [] };
    chapters.push(cur);
    curChapter = c;
    open = null;
  };
  const closeVerse = (endOffset: number, endPage: number) => {
    if (!cur || !open) return;
    const text = cur.text.slice(open.startOffset, endOffset).trim();
    if (text.length >= 3) {
      verses.push({
        chapter: curChapter,
        verse: 0, // numbered in the page-walk pass below
        text,
        confidence: open.speakerOpen ? "speaker" : "block",
        source_pages: `${open.page}-${endPage}`,
      });
    } else {
      logs.push(`ch${curChapter}: verse dropped (empty segment)`);
    }
    open = null;
  };

  for (let pi = 0; pi < pages.length; pi++) {
    const pg = pages[pi];
    const chapIdx = pg.blocks.findIndex((b) => b.kind === "chapter");
    const preBlocks = chapIdx >= 0 ? pg.blocks.slice(0, chapIdx) : pg.blocks;
    const postBlocks = chapIdx >= 0 ? pg.blocks.slice(chapIdx + 1) : [];

    const processBlock = (b: Block) => {
      if (!cur) return;
      if (b.kind === "head" || b.kind === "chapter") return;
      const prevEnd = cur.text.length;
      cur.text += (cur.text ? "\n" : "") + b.text;
      if (b.kind === "speaker") {
        if (open) closeVerse(prevEnd, pg.page);
        open = { startOffset: cur.text.length - b.text.length, page: pg.page, speakerOpen: true };
        return;
      }
      // verse block: blank-line boundary = paragraph boundary
      if (open && !open.speakerOpen) closeVerse(prevEnd, pg.page);
      if (open && open.speakerOpen) open.speakerOpen = false; // content joined the speaker
      if (!open) open = { startOffset: cur.text.length - b.text.length, page: pg.page, speakerOpen: false };
    };

    for (let i = 0; i < preBlocks.length; i++) {
      const b = preBlocks[i];
      if (b.kind !== "verse" && b.kind !== "speaker") continue;
      if (i === 0 && open) {
        // page break: does the open paragraph continue into this block?
        const prevPage = pi > 0 ? pages[pi - 1] : null;
        const prevBlocks = prevPage ? prevPage.blocks.filter((x) => x.kind === "verse" || x.kind === "speaker") : [];
        const prevLast = prevBlocks[prevBlocks.length - 1];
        const prevEndsSentence = prevLast ? /[.?!][\u201d\u2019"']?\s*$/.test(prevLast.text.trim()) : false;
        if (!prevEndsSentence) {
          // paragraph definitely continues across the page break
          cur!.text += (cur!.text ? "\n" : "") + b.text;
          continue;
        }
        // prev ends a sentence: close the paragraph and start a new one here.
        // (A paragraph CAN continue past a sentence across a page break, but
        // defaulting to close is safer: over-supplied paragraph candidates are
        // resolved by the head-constrained DP, while chained merges destroyed
        // page structure.)
        closeVerse(cur!.text.length, pg.page);
        processBlock(b);
        continue;
      }
      processBlock(b);
    }

    if (chapIdx >= 0) {
      const chapBlock: Block = pg.blocks[chapIdx];
      const c = parseChapterMarker(chapBlock.text) ?? curChapter + 1;
      startChapter(c);
      for (const b of postBlocks) processBlock(b);
    }
  }
  // open/cur are assigned inside closures, so TS's control-flow analysis
  // narrows them to null here; read through explicit casts instead.
  const curEnd = cur as Assembled | null;
  const openEnd = open as { startOffset: number; page: number; speakerOpen: boolean } | null;
  if (openEnd !== null && curEnd !== null) closeVerse(curEnd.text.length, pages[pages.length - 1].page);
  return { chapters, verses, logs };
}

interface SpanDef { fromIdx: number; toIdx: number; count: number; firstVerse: number }

// ------------------------------------------------------------ sentence split

interface Sent { start: number; end: number; text: string }

/** Sentence-ish segmentation of a text. */
function splitSentences(text: string): Sent[] {
  const out: Sent[] = [];
  const n = text.length;
  let start = 0;
  for (let i = 0; i < n; i++) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    let j = i + 1;
    while (j < n && /[ \n\u201d\u2019"']/.test(text[j])) j++;
    if (j < n && /[A-Z\u201c"'‘]/.test(text[j])) {
      const prev = text.slice(Math.max(0, i - 12), i + 1).toLowerCase();
      if (/(\bi\.\s?e\.|\bp\.\s?\d*|\bno\.|\bvol\.|\bst\.|\bvs\.)$/.test(prev)) continue;
      out.push({ start, end: j, text: text.slice(start, j).trim() });
      start = j;
    }
  }
  if (start < n) out.push({ start, end: n, text: text.slice(start).trim() });
  return out.filter((s) => s.text.length > 0);
}

/** Page-level verse splitting (final stage).
 *
 * The block assembly yields paragraph candidates; tesseract merges tight
 * paragraphs, so blocks are a lower bound. Recto running heads give the LAST
 * verse that STARTS on the page: walking pages, a head page's paragraph range
 * must contain exactly (head.verse - counter) starts; verso pages get their
 * count distributed from the remaining budget by Sanskrit length prior.
 * Each page's paragraphs are then split by a DP over paragraph starts
 * (preferred), speaker starts (mandatory), sentence/semicolon starts (costed). */
/** Content anchors: scan-verified distinctive phrases (read directly from the
 * OCR pages during reconstruction review). Where the DP's within-run placement
 * drifted (single-sentence verse runs), the matching verse is repositioned to
 * its true slot; the displaced verse takes the found slot. Every application
 * is logged and both verses are marked confidence "anchor". */
const CONTENT_ANCHORS: { chapter: number; verse: number; phrase: RegExp }[] = [
  { chapter: 2, verse: 22, phrase: /casting off old clothes/i },
  { chapter: 2, verse: 71, phrase: /off all desires, lives free from attachments/i },
  { chapter: 2, verse: 72, phrase: /Brahmic state/i },
  { chapter: 3, verse: 1, phrase: /devotion is deemed by you/i },
  { chapter: 4, verse: 7, phrase: /piety languishes/i },
  { chapter: 6, verse: 16, phrase: /eats too much/i },
  { chapter: 18, verse: 66, phrase: /Forsaking all duties/i },
];

function applyContentAnchors(verses: VerseOut[], logs: string[]): void {
  for (const a of CONTENT_ANCHORS) {
    const expectedIdx = verses.findIndex((v) => v.chapter === a.chapter && v.verse === a.verse);
    if (expectedIdx < 0) { logs.push(`anchor c${a.chapter}v${a.verse}: expected slot missing`); continue; }
    const foundIdx = verses.findIndex((v) => v.chapter === a.chapter && a.phrase.test(v.text) && v.verse !== a.verse);
    if (foundIdx < 0) { continue; } // already in place (or phrase absent)
    const tmp = verses[expectedIdx].text;
    verses[expectedIdx].text = verses[foundIdx].text;
    verses[foundIdx].text = tmp;
    verses[expectedIdx].confidence = "anchor";
    verses[foundIdx].confidence = "anchor";
    logs.push(`anchor c${a.chapter}v${a.verse}: swapped content with c${a.chapter}v${verses[foundIdx].verse}`);
  }
}

function pageSplit(
  pages: PageData[],
  verses: VerseOut[],
  skByChapter: Record<number, number[]>,
  expectedCounts: number[],
  logs: string[],
): VerseOut[] {
  const startPageOf = (v: VerseOut): number => Number(v.source_pages.split("-")[0]);
  const headByPage = new Map<number, { chapter: number; verse: number }>();
  for (const pg of pages) if (pg.anchor) headByPage.set(pg.page, { chapter: pg.anchor.chapter, verse: pg.anchor.verse });

  const out: VerseOut[] = [];
  for (let c = 1; c <= 18; c++) {
    const cp = verses.filter((v) => v.chapter === c);
    if (!cp.length) { logs.push(`ch${c}: no paragraphs assembled`); continue; }
    const total = expectedCounts[c - 1];
    const sk = skByChapter[c] ?? [];
    // group paragraphs by start page (ordered)
    const byPage = new Map<number, VerseOut[]>();
    for (const p of cp) {
      const pg = startPageOf(p);
      if (!byPage.has(pg)) byPage.set(pg, []);
      byPage.get(pg)!.push(p);
    }
    const pageList0 = Math.min(...byPage.keys());
    // all pages of the chapter, including pages whose paragraphs were fully
    // merged into neighbours — their head anchors must still constrain runs
    const allChPages = [...new Set([...byPage.keys(), ...pages.filter((pg) => pg.anchor?.chapter === c).map((pg) => pg.page)])]
      .filter((p) => p >= (pageList0 ?? 0))
      .sort((a, b) => a - b);
    const pageList = allChPages;
    if (!pageList.length) continue;
    const heads = pageList.filter((p) => headByPage.get(p)?.chapter === c).map((p) => ({ page: p, verse: headByPage.get(p)!.verse }));

    // run-based verse->page assignment: a run is a maximal page group ending
    // at a head page (head verse = LAST start on that page); the run holds the
    // verse range (prevHead+1 .. head.verse). Assign ranges to pages with a
    // small DP minimizing |page text length - expected translation length|
    // (Sanskrit prior scaled per run); every page gets >= 1 start.
    const counts = new Map<number, number>(); // page -> starts
    const pageText = (p: number) => (byPage.get(p) ?? []).reduce((s, x) => s + x.text.length, 0);
    let counter = 0;
    let runStart = 0; // index into pageList
    for (let i = 0; i < pageList.length; i++) {
      const pgN = pageList[i];
      const h = headByPage.get(pgN);
      const isHead = h && h.chapter === c;
      const isLast = i === pageList.length - 1;
      if (!isHead && !isLast) continue;
      const runPages = pageList.slice(runStart, i + 1);
      const runEndVerse = isHead ? h!.verse : total;
      const runStartVerse = counter + 1;
      const runVerses = Math.max(0, runEndVerse - counter);
      const skSum = (a: number, b: number) => {
        let s = 0;
        for (let x = a; x <= b; x++) s += sk[x - 1] ?? 60;
        return s;
      };
      const allSk = skSum(runStartVerse, runEndVerse);
      const allText = runPages.reduce((s, p) => s + pageText(p), 0);
      const scale = allSk > 0 ? allText / allSk : 2.0;
      // DP: f[k][x] = min cost, textPages[0..k) consumed verses runStartVerse..x-1
      // (pages without text carry continuations only -> 0 starts)
      const textPages = runPages.filter((p) => pageText(p) > 0);
      for (const p of runPages) if (pageText(p) === 0) counts.set(p, 0);
      const INF2 = 1e15;
      const NP = textPages.length;
      if (NP === 0) { counter = runEndVerse; runStart = i + 1; continue; }
      const f: number[][] = Array.from({ length: NP + 1 }, () => Array(runVerses + 1).fill(INF2));
      const choice: number[][] = Array.from({ length: NP + 1 }, () => Array(runVerses + 1).fill(-1));
      f[0][0] = 0;
      for (let k = 1; k <= NP; k++) {
        const pi = textPages[k - 1];
        const pt = pageText(pi);
        for (let x = 0; x <= runVerses; x++) {
          for (let x0 = 0; x0 <= x; x0++) {
            if (f[k - 1][x0] >= INF2) continue;
            const expected = skSum(runStartVerse + x0, runStartVerse + x - 1) * scale;
            const cost = f[k - 1][x0] + Math.abs(pt - Math.max(40, expected));
            if (cost < f[k][x]) { f[k][x] = cost; choice[k][x] = x0; }
          }
        }
      }
      // backtrack
      if (f[NP][runVerses] < INF2) {
        let x = runVerses;
        for (let k = NP; k >= 1; k--) {
          const x0 = choice[k][x];
          counts.set(textPages[k - 1], x - x0);
          x = x0;
        }
      } else {
        // fallback: proportional by text length
        const tsum = allText;
        textPages.forEach((p, k) => {
          const t = pageText(p);
          let n = tsum > 0 ? Math.round((runVerses * t) / tsum) : 0;
          if (k === textPages.length - 1) n = runVerses - textPages.slice(0, k).reduce((s, q) => s + (counts.get(q) ?? 0), 0);
          counts.set(p, Math.max(0, n));
        });
        logs.push(`ch${c}: run ending p${pgN} used proportional fallback`);
      }
      counter = runEndVerse;
      runStart = i + 1;
    }

    // per-page DP
    for (const pgN of pageList) {
      const need = counts.get(pgN) ?? 0;
      const paras = byPage.get(pgN) ?? [];
      if (need === 0) continue;
      if (!paras.length) { logs.push(`ch${c}: page ${pgN} needs ${need} starts but has no paragraphs (text merged elsewhere)`); continue; }
      let flat = "";
      const paraStarts: number[] = [];
      for (const p of paras) { paraStarts.push(flat.length); flat += (flat ? "\n" : "") + p.text; }
      const sents = splitSentences(flat);
      const paraStartSet = new Set<number>(paraStarts);
      const speakerStarts = new Set<number>(
        paras.map((p, i) => (p.confidence === "speaker" ? paraStarts[i] : -1)).filter((x) => x >= 0),
      );
      const spanTextFrom = 0;
      const spanTextTo = flat.length;
      type Cand = { off: number; para: boolean; speaker: boolean };
      const cands: Cand[] = [];
      const seenOff = new Set<number>();
      for (const s of sents) {
        if (s.start <= spanTextFrom || s.start >= spanTextTo) continue;
        if (!seenOff.has(s.start)) { seenOff.add(s.start); cands.push({ off: s.start, para: paraStartSet.has(s.start), speaker: speakerStarts.has(s.start) }); }
      }
      for (let i = spanTextFrom + 1; i < spanTextTo; i++) {
        const ch = flat[i];
        if (ch !== ";" && ch !== ":") continue;
        let j = i + 1;
        while (j < spanTextTo && /[ \n]/.test(flat[j])) j++;
        if (j < spanTextTo && /[A-Z]/.test(flat[j])) {
          const before = flat.slice(Math.max(0, i - 12), i + 1);
          if (/\bsaid\s*:$/i.test(before)) continue;
          if (!seenOff.has(j)) { seenOff.add(j); cands.push({ off: j, para: paraStartSet.has(j), speaker: false }); }
        }
      }
      for (const off of paraStarts) {
        if (off <= spanTextFrom || off >= spanTextTo) continue;
        if (!cands.some((x) => x.off === off)) cands.push({ off, para: true, speaker: speakerStarts.has(off) });
      }
      cands.sort((a, b) => a.off - b.off);
      if (paras.length !== need) logs.push(`ch${c}: page ${pgN}: ${paras.length} paras vs ${need} starts (DP mode)`);
      // synthesize extra boundaries inside the largest gaps when candidates
      // fall short (single-sentence verses merged by OCR)
      if (cands.length < need) {
        const have = cands.map((x) => x.off);
        const edges = [spanTextFrom, ...have, spanTextTo];
        const gaps: { a: number; b: number; len: number }[] = [];
        for (let g = 0; g + 1 < edges.length; g++) {
          const len = edges[g + 1] - edges[g];
          if (len > 60) gaps.push({ a: edges[g], b: edges[g + 1], len });
        }
        gaps.sort((x, y) => y.len - x.len);
        let extra = need - cands.length;
        for (const gap of gaps) {
          if (extra <= 0) break;
          const pieces = Math.min(extra, Math.max(1, Math.floor(gap.len / 90)));
          for (let k = 1; k <= pieces && extra > 0; k++, extra--) {
            const off = gap.a + Math.round((gap.len * k) / (pieces + 1));
            if (!seenOff.has(off)) { seenOff.add(off); cands.push({ off, para: false, speaker: false }); }
          }
        }
        let slot = 1;
        while (extra > 0) {
          const off = spanTextFrom + Math.round(((spanTextTo - spanTextFrom) * slot) / (extra + 1));
          slot++;
          if (!seenOff.has(off)) { seenOff.add(off); cands.push({ off, para: false, speaker: false }); }
          extra--;
          if (slot > 300) break;
        }
        cands.sort((a, b) => a.off - b.off);
      }
      const firstV = (() => {
        let n = 0;
        for (const p2 of pageList) {
          if (p2 === pgN) return n + 1;
          n += Math.max(0, counts.get(p2) ?? 0);
        }
        return n + 1;
      })();
      // identity shortcut: when the paragraph count equals the required starts,
      // the block boundaries ARE the verse boundaries (layout-confirmed)
      if (paras.length === need && paras.length >= 1) {
        let off = 0;
        for (let k = 0; k < paras.length; k++) {
          const text = paras[k].text;
          out.push({
            chapter: c, verse: firstV + k, text,
            confidence: paras[k].confidence === "speaker" ? "speaker" : "block",
            source_pages: `${pgN}-${pgN}`,
          });
          off += text.length + 1;
          void off;
        }
        continue;
      }
      const T = cands.length;
      if (T === 0) { logs.push(`ch${c}: page ${pgN} has no boundary candidates`); continue; }
      // verse numbers for this page: counter+1 .. counter+need
      const skSlice: number[] = [];
      let sumSk = 0;
      for (let k = 0; k < need; k++) { const s = sk[firstV + k - 1] ?? 60; skSlice.push(s); sumSk += s; }
      const spanLen = Math.max(1, spanTextTo - spanTextFrom);
      const expLen = (k: number) => Math.max(30, (skSlice[k - 1] ?? 60) * (spanLen / Math.max(1, sumSk)));
      const segCost = (k: number, a: number, b: number) =>
        Math.abs(Math.log(Math.max(1, b - a) / expLen(k)));
      const INF = 1e15;
      const dp: number[][] = Array.from({ length: need + 1 }, () => Array(T).fill(INF));
      const bk: number[][] = Array.from({ length: need + 1 }, () => Array(T).fill(-1));
      for (let t = 0; t < T; t++) dp[1][t] = 0;
      const noSpeakerBetween = (t1: number, t2: number) => {
        for (const cc of cands) if (cc.speaker && cc.off > cands[t1].off && cc.off < cands[t2].off) return false;
        return true;
      };
      for (let j = 2; j <= need; j++) {
        for (let t = 1; t < T; t++) {
          for (let t2 = 0; t2 < t; t2++) {
            if (dp[j - 1][t2] >= INF) continue;
            if (!noSpeakerBetween(t2, t)) continue;
            const cost = dp[j - 1][t2] + segCost(j - 1, cands[t2].off, cands[t].off)
              - (cands[t2].para ? 0.5 : 0);
            if (cost < dp[j][t]) { dp[j][t] = cost; bk[j][t] = t2; }
          }
        }
      }
      let bestT = -1, bestCost = INF;
      for (let t = 0; t < T; t++) if (dp[need][t] < bestCost) { bestCost = dp[need][t]; bestT = t; }
      const starts: number[] = [];
      const confs: VerseOut["confidence"][] = [];
      if (bestT >= 0 && bestCost < INF) {
        const rev: number[] = [bestT];
        let j = need, t = bestT;
        while (j > 1) { const p2 = bk[j][t]; rev.push(p2); t = p2; j--; }
        rev.reverse();
        for (let k = 0; k < need; k++) {
          starts.push(cands[rev[k]].off);
          confs.push(cands[rev[k]].speaker ? "speaker" : cands[rev[k]].para ? "block" : "heuristic");
        }
      } else {
        logs.push(`ch${c}: page ${pgN} DP infeasible (T=${T}, need=${need}) — even fallback`);
        const chosen = new Set<number>();
        for (const cc of cands) if (cc.speaker && chosen.size < need) chosen.add(cc.off);
        let cursor = 0;
        while (chosen.size < Math.min(need, T) && cursor < T) { chosen.add(cands[cursor].off); cursor++; }
        const sorted = [...chosen].sort((a, b) => a - b);
        for (const off of sorted) {
          starts.push(off);
          confs.push(speakerStarts.has(off) ? "speaker" : paraStartSet.has(off) ? "block" : "heuristic");
        }
      }
      // snap synthesized (non-paragraph, non-sentence) boundaries to word edges
      const snapped = starts.map((off, k) => {
        if (confs[k] === "block" || confs[k] === "speaker" || confs[k] === "anchor") return off;
        let lo = Math.max(spanTextFrom + 1, off - 15);
        let hi = Math.min(spanTextTo - 1, off + 15);
        let best = off;
        let bestDist = Infinity;
        for (let x = lo; x <= hi; x++) {
          if (/\s/.test(flat[x] ?? "") && Math.abs(x - off) < bestDist) { bestDist = Math.abs(x - off); best = x + 1; }
        }
        return best;
      });
      const segs: { start: number; end: number; conf: VerseOut["confidence"] }[] = [];
      for (let k = 0; k < snapped.length; k++) {
        const end = k + 1 < snapped.length ? snapped[k + 1] : spanTextTo;
        segs.push({ start: snapped[k], end, conf: confs[k] });
      }
      const merged: typeof segs = [];
      for (const s of segs) {
        if (s.end - s.start < 25 && merged.length) merged[merged.length - 1].end = s.end;
        else merged.push(s);
      }
      // a leading tiny fragment has no previous to merge into -> merge forward
      if (merged.length >= 2 && merged[0].end - merged[0].start < 25) {
        merged[1].start = merged[0].start;
        merged.shift();
      }
      if (merged.length !== need) logs.push(`ch${c}: page ${pgN}: need=${need} emitted=${merged.length} (degenerate merges)`);
      for (let k = 0; k < merged.length; k++) {
        const s = merged[k];
        const text = flat.slice(s.start, s.end).trim();
        if (text.length < 3) continue;
        out.push({
          chapter: c, verse: firstV + k, text,
          confidence: s.conf,
          source_pages: `${pgN}-${pgN}`,
        });
      }
    }
    // fold degenerate (<25 char) verses into a neighbour, then renumber
    for (let i = 0; i < out.length; i++) {
      if (out[i].chapter !== c) continue;
      if (out[i].text.trim().length < 25) {
        const prevSame = i > 0 && out[i - 1].chapter === c;
        const nextSame = i + 1 < out.length && out[i + 1].chapter === c;
        if (prevSame) {
          out[i - 1].text = `${out[i - 1].text} ${out[i].text}`.trim();
          out.splice(i, 1);
          i--;
        } else if (nextSame) {
          out[i + 1].text = `${out[i].text} ${out[i + 1].text}`.trim();
          out.splice(i, 1);
          i--;
        }
      }
    }
    let rn = 0;
    for (let i = 0; i < out.length; i++) if (out[i].chapter === c) out[i].verse = ++rn;
    // force pass: exact chapter counts
    const idxs: number[] = [];
    for (let i = 0; i < out.length; i++) if (out[i].chapter === c) idxs.push(i);
    let delta = idxs.length - total;
    let guard = 0;
    while (delta < 0 && guard++ < 24) {
      let bestI = -1, bestRatio = 0;
      for (const i of idxs) {
        const v = out[i];
        const exp = Math.max(20, (sk[v.verse - 1] ?? 60) * 2.0);
        const ratio = v.text.length / exp;
        if (ratio > bestRatio && v.text.length > 60) { bestRatio = ratio; bestI = i; }
      }
      if (bestI < 0) break;
      const v = out[bestI];
      const sents = splitSentences(v.text);
      const cuts: number[] = sents.slice(1).map((s) => {
        const rel = v.text.indexOf(s.text.slice(0, 30));
        return rel >= 0 ? rel : -1;
      }).filter((x) => x > 20 && x < v.text.length - 20);
      if (!cuts.length) {
        for (let i = 20; i < v.text.length - 20; i++) {
          if (/;\s+[A-Z]/.test(v.text.slice(i, i + 3))) cuts.push(i + 2);
        }
      }
      if (!cuts.length) {
        for (let i = 20; i < v.text.length - 20; i++) {
          if (/,\s+[A-Z]/.test(v.text.slice(i, i + 3))) cuts.push(i + 2);
          if (/\u2014\s*[A-Za-z]/.test(v.text.slice(i, i + 3))) cuts.push(i + 2);
          if (/[a-z]\s+[A-Z]/.test(v.text.slice(i, i + 3))) cuts.push(i + 2);
        }
        cuts.sort((a, b) => a - b);
      }
      if (!cuts.length) {
        cuts.push(Math.round(v.text.length / 2));
        logs.push(`ch${c}: force split v${v.verse} used the midpoint (no punctuation cut)`);
      }
      const skA = sk[v.verse - 1] ?? 60;
      const skB = sk[v.verse] ?? 60;
      const ideal = (v.text.length * skA) / (skA + skB);
      cuts.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
      const cut = cuts[0];
      const left: VerseOut = { ...v, text: v.text.slice(0, cut).trim() };
      const right: VerseOut = {
        ...v, verse: v.verse + 1, text: v.text.slice(cut).trim(),
        confidence: "heuristic", source_pages: v.source_pages,
      };
      out.splice(bestI, 1, left, right);
      delta++;
    }
    let n = 0;
    for (let i = 0; i < out.length; i++) if (out[i].chapter === c) out[i].verse = ++n;
    if (delta !== 0) logs.push(`ch${c}: force pass could not reach count ${total} (delta ${delta})`);
  }
  applyContentAnchors(out, logs);
  const tally = new Map<number, number>();
  for (const v of out) tally.set(v.chapter, (tally.get(v.chapter) ?? 0) + 1);
  return out;
}

// ---------------------------------------------------------------- validation

/** Wikisource proofread fragments: page -> paragraph texts (ground truth). */
function wsGroundTruth(): Map<number, string[]> {
  const out = new Map<number, string[]>();
  if (!existsSync(WS_HTML)) return out;
  const raw = readFileSync(WS_HTML, "utf8");
  const marks: { idx: number; pos: number }[] = [];
  const re = /data-page-index="(\d+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) marks.push({ idx: Number(m[1]), pos: m.index });
  for (let i = 0; i < marks.length; i++) {
    const to = i + 1 < marks.length ? marks[i + 1].pos : raw.length;
    let seg = raw.slice(marks[i].pos, to);
    seg = seg.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ");
    seg = seg.replace(/<span[^>]*class="pagenum[^"]*"[^>]*>[\s\S]*?<\/span>/gi, " ");
    seg = seg.replace(/<span typeof="mw:Entity"[^>]*>[\s\S]*?<\/span>/gi, " ");
    seg = seg.replace(/<\/p>|<br[^>]*>|<\/div>|<\/dd>/gi, "\n");
    const txt = seg.replace(/<[^>]+>/g, " ");
    const paras = txt
      .split("\n")
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s.length > 55 && !/template|pagenum|data-page|WikimediaOCR/.test(s));
    if (paras.length) out.set(marks[i].idx, paras);
  }
  return out;
}

function normText(s: string): string {
  return s.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- main

function main() {
  mkdirSync(SCAN, { recursive: true });
  const pages = loadPages();
  const { byChapter, gpCounts } = sanskritLengths();

  const anchors = pages.filter((p) => p.anchor).map((p) => p.anchor!);
  console.log(`pages: ${pages.length}, anchors: ${anchors.length}`);
  console.log(`anchors: ${anchors.map((a) => `p${a.page}:c${a.chapter}v${a.verse}`).join(" ")}`);
  console.log(`GP counts: ${gpCounts.join(",")}`);

  const expected = gpCounts.map((n, i) => (i === 12 ? n - 1 : n));
  const { chapters, verses: paraCandidates, logs } = assemble(pages);
  const verses = pageSplit(pages, paraCandidates, byChapter, expected, logs);

  const table: string[] = [];
  for (const ch of chapters) {
    const n = verses.filter((v) => v.chapter === ch.chapter).length;
    table.push(
      `| ${ch.chapter} | ${n} | ${expected[ch.chapter - 1]} | ${n === expected[ch.chapter - 1] ? "1:1" : `delta ${n - expected[ch.chapter - 1]}`} |`,
    );
  }

  const ws = wsGroundTruth();
  let wsMatched = 0;
  let wsTotal = 0;
  const wsReport: string[] = [];
  for (const [page, paras] of ws) {
    for (const para of paras) {
      if (FOOT_SIG.test(para)) continue;
      const key = normText(para).slice(0, 60);
      if (key.length < 30) continue;
      wsTotal++;
      const keyStart = normText(para).slice(0, 30);
      const keyEnd = normText(para).slice(-30);
      const hit = verses.some((v) => {
        const nv = normText(v.text);
        return (keyStart.length >= 20 && nv.includes(keyStart)) || (keyEnd.length >= 20 && nv.includes(keyEnd));
      });
      if (hit) wsMatched++;
      else wsReport.push(`p${page}: MISS ${para.slice(0, 80)}`);
    }
  }

  writeFileSync(OUT_JSON, JSON.stringify({
    source: "Telang 1882, SBE vol. 8",
    license_status: "pd",
    shipped: false,
    acquired_via: "Commons scan OCR (SBE VIII.djvu pages 43-137), tesseract block structure + google line text, 2026-11-30",
    reconstructed_at: new Date().toISOString().slice(0, 10),
    chapters: chapters.map((c) => ({
      chapter: c.chapter,
      sbe_verses: verses.filter((v) => v.chapter === c.chapter).length,
      gp_verses: gpCounts[c.chapter - 1],
    })),
    verses,
  }, null, 2));

  const footAll = pages.flatMap((p) => p.footLines.map((l) => `p${p.page}: ${l}`));
  writeFileSync(OUT_FOOT, footAll.join("\n"));

  const conf: Record<string, number> = {};
  for (const v of verses) conf[v.confidence] = (conf[v.confidence] ?? 0) + 1;
  const alignBad = pages.filter((p) => p.alignRatio < 0.75).map((p) => `p${p.page}:${p.alignRatio.toFixed(2)}`);

  const rep: string[] = [];
  rep.push("# PD reconstruction report (auto-generated)\n");
  rep.push(`pages: ${pages.length} | anchors: ${anchors.length} | verses: ${verses.length}\n`);
  rep.push("| chapter | SBE recon | expected | note |");
  rep.push("| --- | --- | --- | --- |");
  rep.push(...table);
  rep.push(`\nconfidence: ${JSON.stringify(conf)}`);
  rep.push(`\nWS ground truth: ${wsMatched}/${wsTotal} proofread paragraph fragments matched`);
  if (wsReport.length) rep.push("\n## WS misses (first 40)\n```\n" + wsReport.slice(0, 40).join("\n") + "\n```");
  if (alignBad.length) rep.push(`\nlow page alignment (tess<->google): ${alignBad.join(" ")}`);
  rep.push("\n## logs\n```\n" + logs.join("\n") + "\n```");
  writeFileSync(OUT_REPORT, rep.join("\n"));

  console.log(`verses: ${verses.length}`);
  console.log(table.join("\n"));
  console.log(`WS: ${wsMatched}/${wsTotal}`);
  console.log(`wrote ${OUT_JSON}, ${OUT_FOOT}, ${OUT_REPORT}`);
}

main();
