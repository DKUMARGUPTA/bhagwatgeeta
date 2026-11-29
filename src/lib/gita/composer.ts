import type { GitaStory, GitaVerse, Synonyms, Templates } from "./types";
import type { Intent, NluResult } from "./nlu";
import { understand } from "./nlu";
import { buildSafetyBlock, assessSafety } from "./safety";
import type { VerseSearchIndex } from "./search";
import { normalizeText, pickStable, tokenize, verseRef } from "./text";

export interface ChatSession {
  verseId: string | null;
  emotion: string | null;
  domain: string | null;
  lastQuery: string;
}

export type ChipAction =
  | { type: "story"; verseId: string }
  | { type: "animate"; verseId: string }
  | { type: "listen"; verseId: string }
  | { type: "more" }
  | { type: "save"; verseId: string }
  | { type: "example"; verseId: string }
  | { type: "meaning"; verseId: string }
  | { type: "open"; verseId: string }
  | { type: "ask"; query: string };

export interface Chip {
  id: string;
  label: string;
  action: ChipAction;
  variant?: "solid" | "outline" | "ghost";
}

export type ChatBlock =
  | { kind: "empathy"; text: string }
  | { kind: "parallel"; title: string; text: string; setting: string }
  | { kind: "shloka"; verse: GitaVerse; expanded?: boolean }
  | { kind: "example"; title: string; text: string }
  | { kind: "action"; title: string; text: string }
  | { kind: "meaning"; title: string; verse: GitaVerse }
  | { kind: "story"; title: string; story: GitaStory }
  | { kind: "text"; text: string }
  | { kind: "safety"; text: string; care: string; helplines: readonly { id: string; label_hi: string; label_en: string; number: string; note: string }[] }
  | { kind: "clarify"; text: string }
  | { kind: "no_match"; text: string; verses: GitaVerse[] };

export interface ComposedMessage {
  id: string;
  blocks: ChatBlock[];
  chips: Chip[];
  meta: {
    intent: Intent;
    emotion: string | null;
    domain: string | null;
    confidence: number;
    verseId: string | null;
    suggested: GitaVerse[];
  };
}

export interface ComposerContext {
  lang: "hi" | "en";
  templates: Templates;
  synonyms: Synonyms;
  stories: GitaStory[];
  index: VerseSearchIndex;
  session: ChatSession;
}

const ACTION_TITLE = { hi: "आज के लिए एक छोटा कदम", en: "One small step for today" };
const STORY_TITLE = { hi: "कथा-पृष्ठभूमि", en: "Story context" };

let messageCounter = 0;
function nextId(): string {
  messageCounter += 1;
  return `m-${Date.now().toString(36)}-${messageCounter}`;
}

function chip(id: string, label: string, action: ChipAction, variant: Chip["variant"] = "outline"): Chip {
  return { id, label, action, variant };
}

function chipsFor(verse: GitaVerse, ctx: ComposerContext): Chip[] {
  const t = ctx.templates.chips[ctx.lang];
  return [
    chip(`story-${verse.id}`, t.story, { type: "story", verseId: verse.id }),
    chip(`animate-${verse.id}`, t.animate, { type: "animate", verseId: verse.id }),
    chip(`listen-${verse.id}`, t.listen, { type: "listen", verseId: verse.id }),
    chip(`more-${verse.id}`, t.more, { type: "more" }),
    chip(`save-${verse.id}`, t.save, { type: "save", verseId: verse.id }, "solid"),
  ];
}

function empathyFor(verse: GitaVerse | null, emotion: string | null, ctx: ComposerContext, seed: string): string {
  const bucket = emotion && ctx.templates.empathy[emotion] ? emotion : "default";
  const options = ctx.templates.empathy[bucket]?.[ctx.lang] ?? ctx.templates.empathy.default[ctx.lang];
  return pickStable(options, `${seed}-${bucket}`);
}

function answerBlocks(
  verse: GitaVerse,
  ctx: ComposerContext,
  emotion: string | null,
  seed: string
): ChatBlock[] {
  const lang = ctx.lang;
  const blocks: ChatBlock[] = [];
  blocks.push({ kind: "empathy", text: empathyFor(verse, emotion, ctx, seed) });
  blocks.push({
    kind: "parallel",
    title: ctx.templates.arjun_parallel[lang],
    text: verse.context.situation_hi,
    setting: verse.context.setting,
  });
  blocks.push({ kind: "shloka", verse });
  blocks.push({
    kind: "example",
    title: ctx.templates.followups.example[lang],
    text: lang === "en" && verse.example_en ? verse.example_en : verse.example_hi,
  });
  blocks.push({
    kind: "action",
    title: ACTION_TITLE[lang],
    text: lang === "en" && verse.action_step_en ? verse.action_step_en : verse.action_step_hi,
  });
  return blocks;
}

function makeMessage(
  blocks: ChatBlock[],
  chips: Chip[],
  meta: ComposedMessage["meta"]
): ComposedMessage {
  return { id: nextId(), blocks, chips, meta };
}

function baseMeta(nlu: NluResult): ComposedMessage["meta"] {
  return {
    intent: nlu.intent,
    emotion: nlu.emotion,
    domain: nlu.domain,
    confidence: nlu.confidence,
    verseId: null,
    suggested: [],
  };
}

function answerMessage(
  verse: GitaVerse,
  ctx: ComposerContext,
  nlu: NluResult,
  suggested: GitaVerse[] = [],
  opener?: string
): ComposedMessage {
  const blocks = answerBlocks(verse, ctx, nlu.emotion ?? verse.emotions[0] ?? null, nlu.raw);
  if (opener) {
    blocks.unshift({ kind: "text", text: opener });
  }
  const meta = baseMeta(nlu);
  meta.verseId = verse.id;
  meta.emotion = nlu.emotion ?? verse.emotions[0] ?? null;
  meta.suggested = suggested;
  return makeMessage(blocks, chipsFor(verse, ctx), meta);
}

function storyMessage(story: GitaStory, ctx: ComposerContext, nlu: NluResult): ComposedMessage {
  const blocks: ChatBlock[] = [{ kind: "story", title: STORY_TITLE[ctx.lang], story }];
  const meta = baseMeta(nlu);
  const firstVerse = story.verse_ids[0];
  const verse = firstVerse ? ctx.index.findByRef(firstVerse) : null;
  if (verse) {
    meta.verseId = verse.id;
    blocks.push({ kind: "shloka", verse });
  }
  const chips: Chip[] = story.verse_ids
    .map((id) => ctx.index.findByRef(id))
    .filter((v): v is GitaVerse => Boolean(v))
    .map((v) => chip(`open-${v.id}`, verseRef(v, ctx.lang), { type: "open", verseId: v.id }));
  return makeMessage(blocks, chips, meta);
}

/** Main entry point: turn a user utterance into an on-device answer. */
export function composeMessage(input: string, ctx: ComposerContext): ComposedMessage {
  const trimmed = input.trim();
  if (!trimmed) {
    return makeMessage(
      [{ kind: "text", text: ctx.lang === "hi" ? "अपनी बात लिखिए — मैं सुन रहा हूँ।" : "Write what is on your mind — I am listening." }],
      [],
      { intent: "question", emotion: null, domain: null, confidence: 0, verseId: null, suggested: [] }
    );
  }

  // 1. Safety first — never quote a verse in a crisis.
  const safety = assessSafety(trimmed);
  if (safety.isCrisis) {
    const block = buildSafetyBlock(ctx.lang);
    return makeMessage(
      [{ kind: "safety", text: block.text, care: block.care, helplines: block.helplines }],
      [],
      { intent: "question", emotion: null, domain: null, confidence: 1, verseId: null, suggested: [] }
    );
  }

  const nlu = understand(trimmed, ctx.synonyms);
  const current = ctx.session.verseId ? ctx.index.findByRef(ctx.session.verseId) : null;

  // 2. Direct verse reference, e.g. "2.47 dikha do".
  if (nlu.verseRef) {
    const verse = ctx.index.findByRef(nlu.verseRef);
    if (verse) return answerMessage(verse, ctx, nlu);
  }

  // 3. Follow-up intents that depend on session state.
  switch (nlu.intent) {
    case "greeting": {
      const text =
        ctx.lang === "hi"
          ? "नमस्ते। मैं गीता सारथी हूँ — आपकी बात से जुड़ा श्लोक, कथा और आज का उदाहरण लेकर आता हूँ। अपने मन की बात कहिए।"
          : "Namaste. I am Gita Sarathi — I bring a verse, its story and a modern example connected to what you say. Tell me what is on your mind.";
      const chips: Chip[] = (ctx.templates.clarify[ctx.lang].chips.slice(0, 4) as string[]).map((q) =>
        chip(`greet-${q}`, q, { type: "ask", query: q })
      );
      return makeMessage([{ kind: "text", text }], chips, baseMeta(nlu));
    }
    case "thanks": {
      const text =
        ctx.lang === "hi"
          ? "आपके लिए शुभकामनाएँ। जब भी मन में कोई बात हो, यहाँ लिख दीजिए।"
          : "Wishing you well. Whenever something is on your mind, write it here.";
      return makeMessage([{ kind: "text", text }], [], baseMeta(nlu));
    }
    case "example": {
      const target = current ?? ctx.index.search(trimmed, { limit: 1 })[0]?.verse ?? null;
      if (target) {
        return makeMessage(
          [
            {
              kind: "example",
              title: ctx.templates.followups.example[ctx.lang],
              text: ctx.lang === "en" && target.example_en ? target.example_en : target.example_hi,
            },
            { kind: "shloka", verse: target },
          ],
          [chip("listen", ctx.templates.chips[ctx.lang].listen, { type: "listen", verseId: target.id })],
          { ...baseMeta(nlu), verseId: target.id }
        );
      }
      break;
    }
    case "meaning": {
      if (current) {
        return makeMessage(
          [{ kind: "meaning", title: ctx.templates.followups.meaning[ctx.lang], verse: current }],
          [
            chip("listen", ctx.templates.chips[ctx.lang].listen, { type: "listen", verseId: current.id }),
            chip("save", ctx.templates.chips[ctx.lang].save, { type: "save", verseId: current.id }, "solid"),
          ],
          { ...baseMeta(nlu), verseId: current.id }
        );
      }
      break;
    }
    case "story": {
      if (current) {
        const story = ctx.stories.find((s) => s.verse_ids.includes(current.id));
        if (story) return storyMessage(story, ctx, nlu);
      }
      const anyStory = ctx.stories[0];
      if (anyStory) return storyMessage(anyStory, ctx, nlu);
      break;
    }
    case "more": {
      if (current) {
        const next = ctx.index
          .search(ctx.session.lastQuery || "", {
            emotion: ctx.session.emotion ?? nlu.emotion,
            domain: ctx.session.domain ?? nlu.domain,
            exclude: [current.id],
            limit: 1,
          })[0]
          ?? null;
        const target = next?.verse ?? ctx.index.related(current, 1)[0] ?? null;
        if (target) {
          return answerMessage(
            target,
            ctx,
            nlu,
            [],
            ctx.templates.followups.more[ctx.lang]
          );
        }
      }
      break;
    }
    case "listen":
    case "animate":
    case "save": {
      if (current) {
        const text =
          ctx.lang === "hi"
            ? "नीचे दिए विकल्पों में से चुनिए — यह सब आपके ही डिवाइस पर चलते हैं।"
            : "Choose one of the options below — everything runs on your device.";
        return makeMessage([{ kind: "text", text }], chipsFor(current, ctx), {
          ...baseMeta(nlu),
          verseId: current.id,
        });
      }
      break;
    }
    default:
      break;
  }

  // 4. Normal question -> search.
  const phraseStopwords = [...ctx.synonyms.stopwords.hi, ...ctx.synonyms.stopwords.en].map(normalizeText);
  const phraseTokens = tokenize(nlu.normalized);
  const results = ctx.index.search(nlu.tokens.join(" "), {
    emotion: nlu.emotion,
    domain: nlu.domain,
    limit: 6,
    extraTokens: nlu.topicTokens,
    emotionTokens: nlu.emotionTokens,
    phraseStopwords,
    phraseTokens,
  });

  if (results.length === 0) {
    const fallback = ctx.index.search("", {
      emotion: nlu.emotion,
      domain: nlu.domain,
      limit: 3,
      requireMatch: false,
      extraTokens: nlu.topicTokens,
      emotionTokens: nlu.emotionTokens,
      phraseStopwords,
      phraseTokens,
    });
    const verses = fallback.length
      ? fallback.map((r) => r.verse)
      : ctx.index.all().filter((v) => ["2.47", "2.14", "18.66"].includes(v.id));
    return makeMessage(
      [{ kind: "no_match", text: ctx.templates.no_match[ctx.lang], verses }],
      verses.slice(0, 3).map((v) => chip(`open-${v.id}`, verseRef(v, ctx.lang), { type: "open", verseId: v.id })),
      { ...baseMeta(nlu), suggested: verses.slice(0, 3) }
    );
  }

  const top = results[0];
  if (nlu.lowConfidence && top.adjustedScore < 4.2) {
    const suggested = results.slice(0, 2).map((r) => r.verse);
    const clarifyChips: Chip[] = (ctx.templates.clarify[ctx.lang].chips as string[]).map((q) =>
      chip(`clarify-${q}`, q, { type: "ask", query: q })
    );
    return makeMessage(
      [{ kind: "clarify", text: ctx.templates.clarify[ctx.lang].text }],
      clarifyChips,
      { ...baseMeta(nlu), suggested }
    );
  }

  return answerMessage(top.verse, ctx, nlu, results.slice(1, 3).map((r) => r.verse));
}
