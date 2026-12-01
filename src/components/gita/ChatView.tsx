"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Flame,
  HeartHandshake,
  Loader2,
  Quote,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ShlokaCard } from "./ShlokaCard";
import { LotusMark } from "./motifs";
import { useContent } from "./ContentProvider";
import {
  composeMessage,
  crisisCareMessage,
  type ChatBlock,
  type ChatSession,
  type Chip,
  type ChipAction,
  type ComposedMessage,
} from "@/lib/gita/composer";
import { audioUrlFor, playAudioFile, stopAudio } from "@/lib/gita/audio";
import { cancelSpeech, isSpeechSupported, speak } from "@/lib/gita/tts";
import { narrationText, speechText } from "@/lib/gita/verseText";
import { registerChatSend } from "@/lib/gita/chatBridge";
import { polishAnswer } from "@/lib/gita/aiPolish";
import { UI, useT } from "@/lib/gita/strings";
import { useGitaStore } from "@/lib/gita/store";
import { verseRef } from "@/lib/gita/text";
import type { GitaStory, GitaVerse } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text?: string;
  message?: ComposedMessage;
  aiPolished?: boolean;
}

function entryId(): string {
  return `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function ChatView({
  active,
  onOpenVerse,
  onOpenAnimate,
}: {
  active: boolean;
  onOpenVerse: (id: string) => void;
  onOpenAnimate?: (id: string) => void;
}) {
  const { ready, aux, search, stories, verses } = useContent();
  const { lang, t } = useT();
  const ttsRate = useGitaStore((s) => s.ttsRate);
  const ttsGender = useGitaStore((s) => s.ttsGender);
  const toggleBookmark = useGitaStore((s) => s.toggleBookmark);
  const aiPolish = useGitaStore((s) => s.aiPolish);
  const aiKey = useGitaStore((s) => s.aiKey);

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const sessionRef = useRef<ChatSession>({ verseId: null, emotion: null, domain: null, lastQuery: "", crisisTier: null });
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const langRef = useRef(lang);
  langRef.current = lang;
  const auxRef = useRef(aux);
  auxRef.current = aux;
  const searchRef = useRef(search);
  searchRef.current = search;
  const storiesRef = useRef(stories);
  storiesRef.current = stories;
  const aiPolishRef = useRef(aiPolish);
  aiPolishRef.current = aiPolish;
  const aiKeyRef = useRef(aiKey);
  aiKeyRef.current = aiKey;

  const canCompose = ready && Boolean(aux) && Boolean(search);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || !auxRef.current || !searchRef.current) return;

      setInput("");
      setEntries((prev) => [...prev, { id: entryId(), role: "user", text }]);
      setThinking(true);

      const delay = 320 + Math.min(text.length * 5, 420);
      await new Promise((resolve) => setTimeout(resolve, delay));

      try {
        const composed = composeMessage(text, {
          lang: langRef.current,
          templates: auxRef.current!.templates,
          synonyms: auxRef.current!.synonyms,
          stories: storiesRef.current,
          index: searchRef.current!,
          session: sessionRef.current,
        });
        sessionRef.current = {
          verseId: composed.meta.verseId,
          emotion: composed.meta.emotion,
          domain: composed.meta.domain,
          lastQuery: text,
          crisisTier: composed.meta.stickySafety ? "A" : sessionRef.current.crisisTier ?? null,
        };

        // Safety and check-in messages are never sent through AI polish.
        const safetyMessage = composed.blocks[0]?.kind === "safety" || composed.blocks[0]?.kind === "checkin";
        let finalMessage = composed;
        let aiPolished = false;
        if (!safetyMessage && aiPolishRef.current && aiKeyRef.current) {
          const outcome = await polishAnswer(composed.blocks, {
            key: aiKeyRef.current,
            lang: langRef.current,
          });
          if (outcome.polished) {
            finalMessage = { ...composed, blocks: outcome.blocks };
            aiPolished = true;
          }
        }
        setEntries((prev) => [
          ...prev,
          { id: composed.id, role: "assistant", message: finalMessage, aiPolished },
        ]);
      } catch {
        setEntries((prev) => [
          ...prev,
          {
            id: entryId(),
            role: "assistant",
            text: langRef.current === "hi"
              ? "माफ़ कीजिए, इस समय उत्तर नहीं बन पाया। दोबारा कोशिश कीजिए।"
              : "Sorry, I could not build an answer just now. Please try again.",
          },
        ]);
      } finally {
        setThinking(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!active) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, thinking, active]);

  useEffect(() => {
    registerChatSend((text) => {
      void send(text);
    });
    return () => registerChatSend(null);
  }, [send]);

  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);

  async function listenTo(verse: GitaVerse | null) {
    if (!verse) return;
    if (speakingId === verse.id) {
      cancelSpeech();
      stopAudio();
      setSpeakingId(null);
      return;
    }
    // Narration playback first: the pre-generated narration file (example +
    // action step) when present; the device voice falls back honestly.
    setSpeakingId(verse.id);
    const started = await playAudioFile(audioUrlFor(lang === "en" ? "en" : "hi", verse.id), {
      rate: ttsRate,
      onEnded: () => setSpeakingId(null),
    });
    if (started) return;
    if (!isSpeechSupported()) {
      setSpeakingId(null);
      toast.error(t(UI.chat.noVoice));
      return;
    }
    // Absence-safe (ADDENDUM v2 §4d) + Task 3: speak the narration text
    // (meaning when present, else the example & action step), else Sanskrit.
    const text = narrationText(verse, lang) || speechText(verse, lang) || verse.sanskrit;
    if (!text.trim()) {
      setSpeakingId(null);
      return;
    }
    cancelSpeech();
    try {
      await speak(text, lang === "en" ? "en" : "hi", {
        rate: ttsRate,
        gender: ttsGender,
      });
    } finally {
      setSpeakingId(null);
    }
  }

  function handleChip(action: ChipAction, verse: GitaVerse | null) {
    switch (action.type) {
      case "ask":
        void send(action.query);
        break;
      case "crisis_care": {
        // User chose to talk — show the care block (Tier A from now on).
        sessionRef.current = { ...sessionRef.current, crisisTier: "A" };
        setEntries((prev) => [...prev, { id: entryId(), role: "assistant", message: crisisCareMessage(lang, true) }]);
        break;
      }
      case "crisis_continue": {
        // User chose to continue with the Gita — clear the sticky flag.
        sessionRef.current = { ...sessionRef.current, crisisTier: null };
        const ack: ComposedMessage = {
          id: entryId(),
          blocks: [
            {
              kind: "text",
              text: lang === "hi"
                ? "ठीक है। जब तैयार हों, अपने मन की बात लिखिए — मैं यहीं हूँ।"
                : "Okay. Whenever you are ready, write what is on your mind — I am here.",
            },
          ],
          chips: [],
          meta: { intent: "question", emotion: null, domain: null, confidence: 0, verseId: null, suggested: [] },
        };
        setEntries((prev) => [...prev, { id: ack.id, role: "assistant", message: ack }]);
        break;
      }
      case "helpline":
        window.location.href = `tel:${action.number}`;
        break;
      case "story":
        void send(lang === "hi" ? "इससे जुड़ी कहानी सुनाइए" : "tell me the story behind this");
        break;
      case "more":
        void send(lang === "hi" ? "और श्लोक बताइए" : "another verse please");
        break;
      case "example":
        void send(lang === "hi" ? "इसका उदाहरण दीजिए" : "give me an example");
        break;
      case "meaning":
        void send(lang === "hi" ? "इसका मतलब समझाइए" : "explain the meaning");
        break;
      case "listen":
        void listenTo(verse);
        break;
      case "save": {
        if (!verse) break;
        const saved = toggleBookmark(verse.id);
        toast.success(saved ? t(UI.common.followupsSaved) : t(UI.common.followupsUnsaved));
        break;
      }
      case "animate":
        if (verse && onOpenAnimate) {
          onOpenAnimate(verse.id);
        } else {
          toast.info(t(UI.chat.followupsAnimation));
        }
        break;
      case "open":
        onOpenVerse(action.verseId);
        break;
      default:
        break;
    }
  }

  function chipVerse(chip: Chip): GitaVerse | null {
    if ("verseId" in chip.action) {
      return search?.findByRef((chip.action as { verseId: string }).verseId) ?? null;
    }
    return null;
  }

  function submit(event?: React.FormEvent) {
    event?.preventDefault();
    void send(input);
  }

  const suggestions = UI.chat.suggestions as readonly { hi: string; en: string }[];

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={t(UI.chat.title)}>
      {/* Chat header */}
      <div className="shrink-0 border-b border-border/70 bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{t(UI.chat.title)}</h2>
            <p className="truncate text-[11px] text-muted-foreground">{t(UI.chat.subtitle)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-saffron/30 bg-saffron/10 px-2.5 py-1 text-[10px] font-medium text-saffron sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-saffron" />
              {t(UI.chat.onDevice)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full"
              onClick={() => {
                setEntries([]);
                sessionRef.current = { verseId: null, emotion: null, domain: null, lastQuery: "", crisisTier: null };
              }}
              aria-label={t(UI.chat.newChat)}
              title={t(UI.chat.newChat)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-5">
          <div ref={listRef} className="flex flex-col gap-4" aria-live="polite">
            {entries.length === 0 && !thinking && (
              <div className="flex flex-col items-center px-2 py-8 text-center">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-saffron/20 to-sindoor/15 ring-1 ring-saffron/25">
                  <LotusMark className="h-10 w-10" />
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight">{t(UI.chat.emptyTitle)}</h3>
                <p className="mt-1.5 max-w-sm text-[13px] leading-6 text-muted-foreground">
                  {t(UI.chat.emptyBody)}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s.hi}
                      type="button"
                      onClick={() => void send(s[lang])}
                      className="rounded-full border border-border bg-card px-3.5 py-2 text-[12px] font-medium transition-all hover:border-saffron/50 hover:bg-saffron/10 active:scale-95"
                    >
                      {s[lang]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {entries.map((entry) => (
              <MessageBubble
                key={entry.id}
                entry={entry}
                lang={lang}
                speakingId={speakingId}
                onChip={(chip) => handleChip(chip.action, chipVerse(chip))}
                onOpenVerse={onOpenVerse}
                onAnimate={onOpenAnimate}
              />
            ))}

            {thinking && <ThinkingIndicator />}

            {entries.length > 0 && (
              <p className="pt-1 text-center text-[10px] leading-4 text-muted-foreground">
                {t(UI.chat.disclaimer)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border/70 bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <form
          onSubmit={submit}
          className="mx-auto flex w-full max-w-3xl items-end gap-2"
        >
          <div className="relative flex-1">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder={t(UI.chat.placeholder)}
              className="max-h-28 min-h-[46px] resize-none rounded-2xl border-border bg-card pr-4 text-[14px] leading-6"
              aria-label={t(UI.chat.placeholder)}
            />
          </div>
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || !canCompose || thinking}
            className="h-[46px] w-[46px] shrink-0 rounded-2xl"
            aria-label={t(UI.home.askNow)}
          >
            {thinking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </form>
      </div>
    </section>
  );
}

function ThinkingIndicator() {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2.5">
      <AssistantAvatar />
      <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5">
        <span className="flex gap-1">
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-saffron" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-saffron" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-saffron" />
        </span>
        <span className="text-[11px] text-muted-foreground">{t(UI.chat.thinking)}</span>
      </div>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-saffron/25 to-sindoor/15 ring-1 ring-saffron/25">
      <LotusMark className="h-4 w-4" />
    </span>
  );
}

function MessageBubble({
  entry,
  lang,
  speakingId,
  onChip,
  onOpenVerse,
  onAnimate,
}: {
  entry: ChatEntry;
  lang: "hi" | "en";
  speakingId: string | null;
  onChip: (chip: Chip) => void;
  onOpenVerse: (id: string) => void;
  onAnimate?: (id: string) => void;
}) {
  const { t } = useT();

  if (entry.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-[14px] leading-6 text-primary-foreground shadow-sm">
          {entry.text}
        </p>
      </div>
    );
  }

  if (!entry.message) {
    return (
      <div className="flex items-start gap-2.5">
        <AssistantAvatar />
        <p className="max-w-[85%] rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3 text-[14px] leading-6">
          {entry.text}
        </p>
      </div>
    );
  }

  const message = entry.message;

  return (
    <div className="flex items-start gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1 space-y-3">
        {entry.aiPolished && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
            <Sparkles className="h-3 w-3 text-saffron" />
            {lang === "hi" ? "AI पॉलिश लागू — श्लोक अपरिवर्तित" : "AI polish applied — verses untouched"}
          </p>
        )}
        {message.blocks.map((block, i) => (
          <BlockRenderer
            key={`${message.id}-${i}`}
            block={block}
            lang={lang}
            speakingId={speakingId}
            onListen={() => {
              const verse = "verse" in block ? block.verse : null;
              if (verse) onChip({ id: `l-${verse.id}`, label: "", action: { type: "listen", verseId: verse.id } });
            }}
            onOpenVerse={onOpenVerse}
            onAnimate={onAnimate}
          />
        ))}

        {message.meta.suggested.length > 0 && (
          <div className="pt-1">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {t(UI.chat.suggested)}
            </p>
            <div className="flex flex-col gap-2">
              {message.meta.suggested.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onOpenVerse(v.id)}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-saffron/40"
                >
                  <span className="shrink-0 rounded-lg bg-saffron/10 px-2 py-1 text-[10px] font-semibold text-saffron">
                    {verseRef(v, lang)}
                  </span>
                  <span className="shloka-text min-w-0 truncate text-[13px] text-foreground/80">
                    {v.sanskrit.split("\n")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {message.chips.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {message.chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onChip(chip)}
                className={cn(
                  "inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all active:scale-95",
                  chip.variant === "solid"
                    ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                    : "border-border bg-card text-foreground hover:border-saffron/50 hover:bg-saffron/10"
                )}
              >
                {chip.action.type === "listen" && <Volume2 className="h-3 w-3" />}
                {chip.action.type === "story" && <BookOpen className="h-3 w-3" />}
                {chip.action.type === "save" && <HeartHandshake className="h-3 w-3" />}
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BlockRenderer({
  block,
  lang,
  speakingId,
  onListen,
  onOpenVerse,
  onAnimate,
}: {
  block: ChatBlock;
  lang: "hi" | "en";
  speakingId: string | null;
  onListen: () => void;
  onOpenVerse: (id: string) => void;
  onAnimate?: (id: string) => void;
}) {
  const { t } = useT();

  switch (block.kind) {
    case "empathy":
      return (
        <div className="flex items-start gap-2.5">
          <Quote className="mt-1 h-4 w-4 shrink-0 text-saffron/70" />
          <p className="text-[14px] leading-7 text-foreground/90">{block.text}</p>
        </div>
      );

    case "parallel":
      return (
        <div className="rounded-2xl border border-saffron/30 bg-saffron/[0.07] p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-saffron">
            {block.title}
          </p>
          {block.setting && (
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{block.setting}</p>
          )}
          {block.text && (
            <p className="mt-1.5 text-[13px] leading-6 text-foreground/85">{block.text}</p>
          )}
        </div>
      );

    case "chapter_note":
      return (
        <div className="rounded-2xl border border-border bg-muted/40 p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            {block.title}
          </p>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{block.text}</p>
        </div>
      );

    case "shloka":
      return (
        <ShlokaCard
          verse={block.verse}
          compact
          showContext={false}
          onOpen={onOpenVerse}
          onAnimate={onAnimate}
          className="shadow-none"
        />
      );

    case "meaning":
      return (
        <div className="space-y-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            {block.title}
          </p>
          <ShlokaCard
            verse={block.verse}
            compact
            showContext={false}
            initialWords
            onOpen={onOpenVerse}
            onAnimate={onAnimate}
            className="shadow-none"
          />
        </div>
      );

    case "example":
      return (
        <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/20 text-saffron">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {block.title}
            </p>
            <p className="mt-1 text-[13px] leading-6 text-foreground/90">{block.text}</p>
          </div>
        </div>
      );

    case "action":
      return (
        <div className="flex items-start gap-3 rounded-2xl border border-saffron/40 bg-saffron/[0.08] p-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-saffron/20 text-saffron">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-saffron">
              {block.title}
            </p>
            <p className="mt-1 text-[13px] leading-6 text-foreground/90">{block.text}</p>
          </div>
        </div>
      );

    case "story":
      return <StoryBlock story={block.story} title={block.title} lang={lang} />;

    case "text":
      return <p className="text-[14px] leading-7 text-foreground/90">{block.text}</p>;

    case "safety":
      return (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/[0.06] p-4">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-4 w-4 text-destructive" />
            <p className="text-sm font-semibold text-destructive">{t(UI.chat.safetyTitle)}</p>
          </div>
          <p className="mt-2 text-[13px] leading-6 text-foreground/90">{block.text}</p>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{block.care}</p>
          <div className="mt-3 space-y-2">
            {block.helplines.map((line) => (
              <a
                key={line.id}
                href={`tel:${line.number}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-background/80 px-3 py-2.5 transition-colors hover:bg-destructive/10"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-medium">
                    {lang === "hi" ? line.label_hi : line.label_en}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    {line.url ? line.url : `${t(UI.chat.verifiedLabel)} ${line.verifiedOn}`}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-destructive px-3 py-1 text-[12px] font-semibold text-white">
                  {line.number}
                </span>
              </a>
            ))}
          </div>
        </div>
      );

    case "checkin":
      return (
        <div className="rounded-2xl border border-saffron/40 bg-saffron/[0.07] p-4">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-4 w-4 text-saffron" />
            <p className="text-sm font-semibold">{block.text ? t(UI.chat.checkinTitle) : ""}</p>
          </div>
          <p className="mt-2 text-[13px] leading-6 text-foreground/90">{block.text}</p>
        </div>
      );

    case "clarify":
      return (
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[14px] leading-6 text-foreground/90">{block.text}</p>
        </div>
      );

    case "no_match":
      return (
        <div className="space-y-3">
          <p className="text-[14px] leading-6 text-foreground/90">{block.text}</p>
          <div className="flex flex-col gap-2">
            {block.verses.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onOpenVerse(v.id)}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-saffron/40"
              >
                <span className="shrink-0 rounded-lg bg-saffron/10 px-2 py-1 text-[10px] font-semibold text-saffron">
                  {verseRef(v, lang)}
                </span>
                <span className="shloka-text min-w-0 truncate text-[13px] text-foreground/80">
                  {v.sanskrit.split("\n")[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      );

    default:
      return null;
  }
}

function StoryBlock({
  story,
  title,
  lang,
}: {
  story: GitaStory;
  title: string;
  lang: "hi" | "en";
}) {
  const { t } = useT();
  const labels: Record<string, { hi: string; en: string }> = {
    gita_context: { hi: "गीता का कथा-संदर्भ", en: "Gita narrative context" },
    mahabharata: { hi: "महाभारत से", en: "From the Mahabharata" },
    modern: { hi: "आज का उदाहरण", en: "Modern illustration" },
  };
  const label = labels[story.source_type] ?? labels.modern;
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </p>
        <span className="shrink-0 rounded-full bg-saffron/10 px-2 py-1 text-[10px] font-medium text-saffron">
          {label[lang]}
        </span>
      </div>
      <h4 className="mt-2 text-[15px] font-semibold leading-snug">{story.title}</h4>
      <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-muted-foreground">
        {story.text_hi}
      </p>
      <p className="mt-2 text-[10px] leading-4 text-muted-foreground/80">{story.source_note}</p>
      {story.source_type === "modern" && (
        <p className="mt-2 flex items-center gap-1.5 text-[10px] font-medium text-saffron">
          <Flame className="h-3 w-3" />
          {t(UI.stories.honestLabel)}
        </p>
      )}
    </div>
  );
}
