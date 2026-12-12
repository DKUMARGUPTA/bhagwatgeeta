"use client";

import { useEffect, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Copy,
  Languages,
  Share2,
  Square,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LotusMark, OrnamentRule } from "./motifs";
import { useGitaStore } from "@/lib/gita/store";
import { UI, useT } from "@/lib/gita/strings";
import { audioUrlFor, playAudioFile, stopAudio, type AudioKind } from "@/lib/gita/audio";
import { cancelSpeech, isSpeechSupported, speak, type SpeechLang } from "@/lib/gita/tts";
import { verseRef } from "@/lib/gita/text";
import {
  copyPayload,
  displayTranslit,
  hasKeyTerms,
  hasTranslit,
  hasWords,
  meaningSource,
  meaningStatusLabel,
  narrationAvailable,
  narrationText,
  speechText,
  verseShareUrl,
} from "@/lib/gita/verseText";
import type { GitaVerse } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

export function ShlokaCard({
  verse,
  compact = false,
  showContext = true,
  initialWords = false,
  onOpen,
  onAnimate,
  className,
}: {
  verse: GitaVerse;
  compact?: boolean;
  showContext?: boolean;
  initialWords?: boolean;
  onOpen?: (verseId: string) => void;
  onAnimate?: (verseId: string) => void;
  className?: string;
}) {
  const { lang, t } = useT();
  const ttsRate = useGitaStore((s) => s.ttsRate);
  const ttsGender = useGitaStore((s) => s.ttsGender);
  const isBookmarked = useGitaStore((s) => s.isBookmarked);
  const toggleBookmark = useGitaStore((s) => s.toggleBookmark);

  const [showEnglish, setShowEnglish] = useState(lang === "en");
  const [showWords, setShowWords] = useState(initialWords);
  const [speaking, setSpeaking] = useState(false);
  const [speakingLine, setSpeakingLine] = useState<number | null>(null);
  const [ttsOpen, setTtsOpen] = useState(false);

  useEffect(() => {
    setShowEnglish(lang === "en");
  }, [lang]);

  const saved = isBookmarked(verse.id);
  const sanskritLines = verse.sanskrit.split("\n").filter(Boolean);
  const meaningSrc = meaningSource(verse, lang);
  const meaning = meaningSrc?.text ?? null;
  // Hindi/English toggle: visible when two languages are available in ANY source
  const showEnglishToggle = Boolean(
    (verse.hindi?.trim() || verse.meaning_hi?.trim()) && (verse.english?.trim() || verse.meaning_en?.trim())
  );
  const meaningLang: "hi" | "en" = meaningSrc?.lang ?? (lang === "en" ? "hi" : "en");

  type ListenOptionId = "sa-chant" | "hi-meaning" | "hi-narr" | "en-meaning" | "en-narr";
  const listenOptions: { id: ListenOptionId; label: string; sub: string; available: boolean }[] = [
    {
      id: "sa-chant",
      label: t(UI.audio.chantSa),
      sub: t(UI.audio.chantSub),
      available: Boolean(verse.sanskrit?.trim()),
    },
    {
      id: "hi-narr",
      label: t(UI.audio.narrHi),
      sub: t(UI.audio.narrSub),
      available: narrationAvailable(verse, "hi"),
    },
    {
      id: "en-narr",
      label: t(UI.audio.narrEn),
      sub: t(UI.audio.narrSub),
      available: narrationAvailable(verse, "en"),
    },
    {
      id: "hi-meaning",
      label: t(UI.audio.meaningHi),
      sub: t(UI.audio.meaningSub),
      available: Boolean(speechText(verse, "hi")?.trim()),
    },
    {
      id: "en-meaning",
      label: t(UI.audio.meaningEn),
      sub: t(UI.audio.meaningSub),
      available: Boolean(speechText(verse, "en")?.trim()),
    },
  ];
  const availableListen = listenOptions.filter((o) => o.available);

  async function handleListen(opt: ListenOptionId) {
    setTtsOpen(false);
    if (speaking) {
      cancelSpeech();
      stopAudio();
      setSpeaking(false);
      setSpeakingLine(null);
      return;
    }

    // Recorded playback first (human chant / prepared narration); falls back
    // to the device voice with an honest note when the file is absent.
    const narrKind: AudioKind | null =
      opt === "sa-chant" ? "sa" : opt === "hi-narr" ? "hi" : opt === "en-narr" ? "en" : null;
    if (narrKind) {
      setSpeaking(true);
      setSpeakingLine(null);
      const started = await playAudioFile(audioUrlFor(narrKind, verse.id), {
        rate: ttsRate,
        onEnded: () => {
          setSpeaking(false);
          setSpeakingLine(null);
        },
      });
      if (started) return;
      setSpeaking(false);
      toast.info(t(UI.audio.fallbackNote));
    }

    if (!isSpeechSupported()) {
      toast.error(t(UI.chat.noVoice));
      return;
    }

    const text =
      opt === "sa-chant"
        ? verse.sanskrit
        : opt === "hi-meaning"
          ? speechText(verse, "hi")
          : opt === "en-meaning"
            ? speechText(verse, "en")
            : opt === "hi-narr"
              ? narrationText(verse, "hi")
              : narrationText(verse, "en");
    if (!text?.trim()) return;
    const speechLang: SpeechLang = opt.startsWith("sa") ? "sa" : opt.startsWith("hi") ? "hi" : "en";
    setSpeaking(true);
    setSpeakingLine(null);
    try {
      await speak(text, speechLang, {
        rate: ttsRate,
        gender: ttsGender,
        onBoundary: (charIndex) => {
          if (speechLang !== "sa") return;
          let acc = 0;
          for (let i = 0; i < sanskritLines.length; i++) {
            acc += sanskritLines[i].length + 1;
            if (charIndex < acc) {
              setSpeakingLine(i);
              break;
            }
          }
        },
      });
    } finally {
      setSpeaking(false);
      setSpeakingLine(null);
    }
  }

  async function handleCopy() {
    const payload = `${copyPayload(verse, lang)}\n\n— ${verseRef(verse, lang)}\n\n${verseShareUrl(verse.id)}`;
    try {
      await navigator.clipboard.writeText(payload);
      toast.success(t(UI.common.copied));
    } catch {
      toast.error(t(UI.common.error));
    }
  }

  async function handleShare() {
    const payload = `${copyPayload(verse, lang)}\n\n— ${verseRef(verse, lang)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: verseRef(verse, lang), text: payload, url: verseShareUrl(verse.id) });
      } else {
        await navigator.clipboard.writeText(`${payload}\n\n${verseShareUrl(verse.id)}`);
        toast.success(t(UI.common.copied));
      }
    } catch {
      /* user cancelled share sheet */
    }
  }

  function handleSave() {
    const nowSaved = toggleBookmark(verse.id);
    toast.success(nowSaved ? t(UI.common.followupsSaved) : t(UI.common.followupsUnsaved));
  }

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md hover:shadow-saffron/15",
        className
      )}
    >
      <span className="saffron-rule absolute inset-x-0 top-0 h-[3px]" aria-hidden="true" />
      <LotusMark
        className="pointer-events-none absolute -bottom-6 -right-6 h-32 w-32 opacity-[0.06]"
        aria-hidden
      />

      <div className={cn("relative", compact ? "p-4" : "p-5 sm:p-6")}>
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-saffron">
              {verse.speaker}
            </p>
            <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-foreground">
              {verseRef(verse, lang)}
              {verse.meta_status && verse.meta_status !== "curated" && (
                <span
                  className="shrink-0 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                  title={lang === "hi" ? "सहायक मेटाडेटा समीक्षा-योग्य है" : "Metadata pending editorial review"}
                >
                  {lang === "hi" ? "संशोधन-योग्य (draft)" : "Needs review (draft)"}
                </span>
              )}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            {lang === "hi"
              ? `अध्याय ${verse.chapter}`
              : `Chapter ${verse.chapter}`}{" "}
            · {verse.verse}
          </span>
        </header>

        <div className={cn("shloka-text mt-4 text-foreground", compact ? "text-[1.15rem]" : "text-[1.35rem] sm:text-[1.5rem]")}>
          {sanskritLines.map((line, i) => (
            <p
              key={i}
              className={cn(
                "reveal-line transition-colors duration-300",
                speakingLine === i && "text-saffron drop-shadow-[0_0_14px_var(--saffron)]"
              )}
              style={{ animationDelay: `${i * 160}ms` }}
            >
              {line}
            </p>
          ))}
        </div>

        {displayTranslit(verse) && (
          <p className="mt-3 text-[13px] italic leading-relaxed text-muted-foreground">
            {displayTranslit(verse)!.replace(/\n/g, " ")}
          </p>
        )}

        <OrnamentRule className="my-4" />

        <div className="rounded-xl bg-muted/55 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {meaningSrc?.origin === "app"
                ? meaningStatusLabel(verse, lang)
                : meaning === null
                  ? t(UI.read.meaning)
                  : meaningLang === "en"
                    ? t(UI.read.englishMeaning)
                    : t(UI.read.hindiMeaning)}
            </span>
            {showEnglishToggle && (
              <button
                type="button"
                onClick={() => setShowEnglish((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-saffron transition-colors hover:bg-saffron/10"
              >
                <Languages className="h-3 w-3" />
                {showEnglish ? "हिन्दी" : "English"}
              </button>
            )}
          </div>
          {meaning === null ? (
            <p className="text-[14px] italic leading-7 text-muted-foreground">
              {t(UI.read.meaningPending)}
            </p>
          ) : (
            <p className="text-[15px] leading-7 text-foreground/90">{meaning}</p>
          )}
        </div>

        {hasKeyTerms(verse) && (
          <div className="mt-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {t(UI.read.keyTerms)}
            </p>
            <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-xl border border-border/70 p-3 sm:grid-cols-2">
              {verse.key_terms!.map((term) => (
                <div key={term.sa} className="flex flex-wrap gap-1.5 text-[13px] leading-6">
                  <dt className="shrink-0 font-medium text-saffron">{term.sa}</dt>
                  <dd className="text-muted-foreground">
                    {lang === "hi" ? term.hi : `${term.en} · ${term.hi}`}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {(!compact || initialWords) && hasWords(verse) && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowWords((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              aria-expanded={showWords}
            >
              {showWords ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {t(UI.read.wordMeanings)}
            </button>
            {showWords && (
              <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 rounded-xl border border-border/70 p-3 sm:grid-cols-2">
                {verse.words.map((item) => (
                  <div key={item.w} className="flex gap-2 text-[13px] leading-6">
                    <dt className="shrink-0 font-medium text-saffron">{item.w}</dt>
                    <dd className="text-muted-foreground">{item.m}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {!compact && showContext && verse.context.kind === "verse" && (verse.context.setting || verse.context.situation_hi) && (
          <div className="mt-4 rounded-xl border border-dashed border-saffron/40 bg-saffron/[0.06] p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-saffron">
              {t(UI.read.context)}
            </p>
            {verse.context.setting && (
              <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
                {verse.context.setting}
              </p>
            )}
            {verse.context.situation_hi && (
              <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
                {verse.context.situation_hi}
              </p>
            )}
          </div>
        )}

        {!compact && showContext && verse.context.kind === "chapter" && verse.context.note_hi && (
          <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/40 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {t(UI.read.chapterContext)}
            </p>
            <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
              {verse.context.note_hi}
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Popover open={ttsOpen} onOpenChange={setTtsOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-full px-3 text-xs"
                onClick={() => {
                  if (speaking) {
                    cancelSpeech();
                    stopAudio();
                    setSpeaking(false);
                    setSpeakingLine(null);
                  }
                }}
              >
                {speaking ? <Square className="mr-1.5 h-3.5 w-3.5" /> : <Volume2 className="mr-1.5 h-3.5 w-3.5" />}
                {speaking ? t(UI.common.stop) : t(UI.common.listen)}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto min-w-56 p-2">
              <p className="px-2 pb-1.5 pt-1 text-[11px] font-medium text-muted-foreground">
                {t(UI.chat.listenOptions)}
              </p>
              <div className="flex flex-col gap-1">
                {availableListen.map((opt) => (
                  <Button
                    key={opt.id}
                    variant="ghost"
                    size="sm"
                    className="h-auto justify-start rounded-lg px-3 py-2 text-left"
                    onClick={() => handleListen(opt.id)}
                  >
                    <Volume2 className="mr-2 mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" />
                    <span className="flex flex-col items-start gap-0.5">
                      <span className="text-xs font-medium">{opt.label}</span>
                      <span className="text-[10px] leading-3 text-muted-foreground">{opt.sub}</span>
                    </span>
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-full px-3 text-xs"
            onClick={handleSave}
            aria-pressed={saved}
          >
            {saved ? (
              <BookmarkCheck className="mr-1.5 h-3.5 w-3.5 text-saffron" />
            ) : (
              <Bookmark className="mr-1.5 h-3.5 w-3.5" />
            )}
            {saved ? t(UI.chips.saved) : t(UI.chips.save)}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-full px-2.5 text-xs"
            onClick={handleCopy}
            aria-label={t(UI.common.copy)}
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          {onAnimate && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 rounded-full px-2.5 text-xs"
              onClick={() => onAnimate(verse.id)}
              aria-label={lang === "hi" ? "दृश्य देखें" : "Watch scene"}
            >
              <Clapperboard className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-full px-2.5 text-xs"
            onClick={handleShare}
            aria-label={t(UI.common.share)}
          >
            <Share2 className="h-3.5 w-3.5" />
          </Button>

          {onOpen && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-9 rounded-full px-3 text-xs text-saffron"
              onClick={() => onOpen(verse.id)}
            >
              {t(UI.home.tapToRead)}
            </Button>
          )}
        </div>

        {!compact && verse.source_note && (
          <p className="mt-3 text-[11px] leading-5 text-muted-foreground/80">{verse.source_note}</p>
        )}
      </div>
    </article>
  );
}
