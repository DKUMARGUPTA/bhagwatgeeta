"use client";

import {
  ArrowRight,
  Brain,
  CloudRain,
  Compass,
  Flame,
  HeartCrack,
  Scale,
  Sparkles,
  UserX,
  Wind,
  Bookmark,
  NotebookPen,
  CalendarCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { HeroScene, LotusMark, PetalField } from "./motifs";
import { ShlokaCard } from "./ShlokaCard";
import { useContent } from "./ContentProvider";
import {
  formatDuration,
  sceneTitle,
  storyDuration,
  type CinemaStory,
} from "@/lib/gita/cinema";
import { UI, useT } from "@/lib/gita/strings";
import { useGitaStore } from "@/lib/gita/store";
import { cn } from "@/lib/utils";

const MOODS = [
  { key: "anger", icon: Flame, query: { hi: "गुस्सा control नहीं हो रहा", en: "my anger is out of control" } },
  { key: "fear", icon: CloudRain, query: { hi: "बहुत डर लग रहा है", en: "I am really scared" } },
  { key: "grief", icon: HeartCrack, query: { hi: "मन बहुत उदास है", en: "I feel deeply sad" } },
  { key: "anxiety", icon: Brain, query: { hi: "चिंता बहुत हो रही है", en: "anxiety is too much" } },
  { key: "loneliness", icon: UserX, query: { hi: "बहुत अकेला feel हो रहा है", en: "I feel very lonely" } },
  { key: "jealousy", icon: Scale, query: { hi: "सबसे compare हो रहा हूँ", en: "I keep comparing myself" } },
  { key: "confusion", icon: Compass, query: { hi: "समझ नहीं आ रहा क्या करूँ", en: "I cannot decide what to do" } },
  { key: "restlessness", icon: Wind, query: { hi: "मन शांत नहीं है", en: "my mind will not settle" } },
] as const;

function dayOfYear(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now.getTime() - start.getTime()) / 86400000);
}

export function HomeView({
  onNavigate,
  onAsk,
  onOpenVerse,
  onOpenChapter,
  cinemaStories,
  onPlayCinema,
}: {
  onNavigate: (view: "chat" | "read" | "cinema" | "stories" | "saved") => void;
  onAsk: (query: string) => void;
  onOpenVerse: (id: string) => void;
  onOpenChapter: (chapter: number) => void;
  cinemaStories: CinemaStory[];
  onPlayCinema: (story: CinemaStory) => void;
}) {
  const { ready, error, index, verses, aux, reload } = useContent();
  const { lang, t } = useT();
  const bookmarks = useGitaStore((s) => s.bookmarks);
  const journal = useGitaStore((s) => s.journal);
  const streak = useGitaStore((s) => s.streak);

  const vod = verses.length > 0 ? verses[dayOfYear() % verses.length] : null;

  if (!ready) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <Skeleton className="h-64 w-full rounded-3xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <Alert variant="destructive">
          <AlertTitle>{t(UI.common.error)}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>{error}</span>
            <Button variant="outline" size="sm" className="w-fit" onClick={reload}>
              {t(UI.common.retry)}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-5 sm:px-6 sm:py-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-border shadow-sm">
        <div className="absolute inset-0 bg-gradient-to-b from-[#3d100c] via-[#6b1f15] to-[#a8401f]" />
        <div className="absolute inset-0 paper-texture opacity-40" />
        <PetalField count={5} />
        <div className="relative z-10 px-6 pb-3 pt-7 sm:max-w-[58%] sm:px-8 sm:pb-8 sm:pt-10">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-gold">
            <Sparkles className="h-3.5 w-3.5" />
            {lang === "hi" ? "श्रीमद्भगवद्गीता" : "Shrimad Bhagavad Gita"}
          </div>
          <h2 className="mt-3 max-w-xl whitespace-pre-line text-[27px] font-semibold leading-[1.25] tracking-tight text-[#fdf3e3] sm:text-4xl sm:leading-tight">
            {t(UI.home.heroTitle)}
          </h2>
          <p className="mt-3 max-w-lg text-[13px] leading-6 text-[#f6e3c0]/85 sm:text-[15px]">
            {t(UI.home.heroBody)}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              className="h-11 rounded-full bg-[#f6e3c0] px-6 text-sm font-semibold text-[#3d100c] shadow-lg hover:bg-[#fff3d8]"
              onClick={() => onNavigate("chat")}
            >
              {t(UI.home.askNow)}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-11 rounded-full border-[#f6e3c0]/40 bg-white/5 px-5 text-sm font-medium text-[#f6e3c0] backdrop-blur hover:bg-white/10 hover:text-[#fff3d8]"
              onClick={() => onNavigate("read")}
            >
              {t(UI.nav.read)}
            </Button>
          </div>
        </div>
        <HeroScene className="relative -mt-1 block h-56 w-full opacity-95 sm:absolute sm:inset-y-0 sm:right-0 sm:mt-0 sm:h-full sm:w-[54%] sm:[mask-image:linear-gradient(to_right,transparent,black_24%)]" />
      </section>

      {/* Katha Cinema showcase */}
      {cinemaStories.length > 0 && (
        <section aria-labelledby="cinema-heading">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h3 id="cinema-heading" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-saffron/12 text-saffron">
                  <Sparkles className="h-4 w-4" />
                </span>
                {t(UI.cinema.title)}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{t(UI.cinema.subtitle)}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("cinema")}
              className="shrink-0 text-xs font-semibold text-saffron transition-colors hover:text-saffron/80"
            >
              {lang === "hi" ? "सब देखें" : "See all"}
            </button>
          </div>
          <div className="hide-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {cinemaStories.map((story) => (
              <button
                key={story.id}
                type="button"
                onClick={() => onPlayCinema(story)}
                className="group relative h-48 w-32 shrink-0 overflow-hidden rounded-2xl border border-border shadow-sm transition-all hover:-translate-y-1 hover:border-gold/50 hover:shadow-lg sm:h-56 sm:w-40"
                aria-label={`${t(UI.cinema.play)} ${sceneTitle(story, lang)}`}
              >
                <img src={story.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <div className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
                  <span className="text-[10px] font-bold">{formatDuration(storyDuration(story, lang))}m</span>
                </div>
                <div className="absolute inset-x-0 bottom-0 p-2.5 text-left">
                  <p className="text-[13px] font-bold leading-tight text-white">{sceneTitle(story, lang)}</p>
                  <p className="mt-0.5 text-[10px] text-white/60">{lang === "hi" ? story.tagline_hi : story.tagline_en}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Verse of the day */}
      <section aria-labelledby="vod-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h3 id="vod-heading" className="text-lg font-semibold tracking-tight">
              {t(UI.home.verseOfDay)}
            </h3>
            <p className="text-xs text-muted-foreground">
              {index
                ? `${t(UI.common.chapter)} ${vod?.chapter} · ${t(UI.common.verse)} ${vod?.verse}`
                : ""}
            </p>
          </div>
          <LotusMark className="h-6 w-6 opacity-70" />
        </div>
        {vod ? (
          <ShlokaCard verse={vod} compact showContext={false} onOpen={onOpenVerse} />
        ) : (
          <Skeleton className="h-64 w-full rounded-2xl" />
        )}
      </section>

      {/* Mood chips */}
      <section aria-labelledby="mood-heading">
        <div className="mb-3">
          <h3 id="mood-heading" className="text-lg font-semibold tracking-tight">
            {t(UI.home.moodTitle)}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(UI.home.moodBody)}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MOODS.map((mood) => {
            const Icon = mood.icon;
            const label =
              lang === "hi"
                ? aux?.synonyms.emotions[mood.key]?.label_hi ?? mood.key
                : aux?.synonyms.emotions[mood.key]?.label_en ?? mood.key;
            return (
              <button
                key={mood.key}
                type="button"
                onClick={() => onAsk(mood.query[lang])}
                className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-saffron/50 hover:shadow-md active:translate-y-0"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-saffron/12 text-saffron transition-colors group-hover:bg-saffron/20">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[13px] font-medium leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Journey */}
      <section aria-labelledby="journey-heading">
        <h3 id="journey-heading" className="mb-3 text-lg font-semibold tracking-tight">
          {t(UI.home.journey)}
        </h3>
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { icon: CalendarCheck, value: streak, label: UI.home.streak },
            { icon: Bookmark, value: bookmarks.length, label: UI.home.savedCount },
            { icon: NotebookPen, value: journal.length, label: UI.home.reflections },
          ].map((stat) => (
            <button
              key={stat.label.hi}
              type="button"
              onClick={() => onNavigate("saved")}
              className="rounded-2xl border border-border bg-card p-3 text-left transition-colors hover:border-saffron/40 sm:p-4"
            >
              <stat.icon className="h-4 w-4 text-saffron" />
              <p className="mt-2 text-2xl font-semibold leading-none">{stat.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{t(stat.label)}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Chapters */}
      <section aria-labelledby="chapters-heading">
        <div className="mb-3">
          <h3 id="chapters-heading" className="text-lg font-semibold tracking-tight">
            {t(UI.home.chaptersTitle)}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(UI.home.chaptersBody)}</p>
        </div>
        <div className="hide-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {(index?.chapters ?? []).map((ch) => (
            <button
              key={ch.chapter}
              type="button"
              disabled={!ch.available}
              onClick={() => onOpenChapter(ch.chapter)}
              className={cn(
                "flex min-w-[132px] flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all",
                ch.available
                  ? "border-border bg-card hover:-translate-y-0.5 hover:border-saffron/50 hover:shadow-md"
                  : "cursor-not-allowed border-dashed border-border/70 bg-muted/40 opacity-60"
              )}
            >
              <span className="text-[11px] font-medium text-saffron">
                {t(UI.common.chapter)} {ch.chapter}
              </span>
              <span className="text-[13px] font-medium leading-snug">
                {lang === "hi" ? ch.title_hi : ch.title_en}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {ch.available ? `${ch.total_verses} ${t(UI.common.verses)}` : t(UI.read.comingSoon)}
              </span>
            </button>
          ))}
        </div>
      </section>

      <p className="flex items-center justify-center gap-2 pb-2 text-center text-[11px] text-muted-foreground">
        <Badge variant="outline" className="h-6 rounded-full border-saffron/40 px-2.5 text-[10px] font-normal text-saffron">
          {t(UI.home.offlineBadge)}
        </Badge>
      </p>
    </div>
  );
}
