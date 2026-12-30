"use client";

import { useEffect, useMemo, useState } from "react";
import { Clapperboard, Clock, Play, Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatDuration,
  loadCinema,
  sceneTagline,
  sceneTitle,
  storyDuration,
  type CinemaStory,
} from "@/lib/gita/cinema";
import { useT, UI } from "@/lib/gita/strings";
import { useGitaStore } from "@/lib/gita/store";
import { cn } from "@/lib/utils";

export function CinemaView({
  stories,
  loading,
  error,
  onPlay,
}: {
  stories: CinemaStory[];
  loading: boolean;
  error: string | null;
  onPlay: (story: CinemaStory) => void;
}) {
  const { lang, t } = useT();

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-2/3 rounded-xl" />
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[9/14] rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10 text-center sm:px-6">
        <Clapperboard className="mx-auto h-10 w-10 text-muted-foreground/50" />
        <p className="mt-3 text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  const featured = stories[0];
  const rest = stories.slice(1);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-6 pt-5 sm:px-6 sm:pt-8">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {t(UI.cinema.title)}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(UI.cinema.subtitle)}</p>
        </div>
        <span className="mt-1 hidden shrink-0 items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-3 py-1 text-[11px] font-semibold text-saffron sm:flex">
          <Sparkles className="h-3.5 w-3.5" />
          {t(UI.cinema.offline)}
        </span>
      </header>

      {featured && (
        <button
          type="button"
          onClick={() => onPlay(featured)}
          className="group relative block w-full overflow-hidden rounded-3xl border border-border text-left shadow-lg transition-all hover:border-gold/40 hover:shadow-xl"
          aria-label={`${t(UI.cinema.play)} ${sceneTitle(featured, lang)}`}
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden sm:aspect-[16/8]">
            <img
              src={featured.cover}
              alt=""
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1a0705]/95 via-[#1a0705]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 sm:p-6">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold">
                  {t(UI.cinema.featured)}
                </p>
                <h3 className="mt-1.5 text-xl font-bold text-[#fdf3e3] sm:text-2xl">
                  {sceneTitle(featured, lang)}
                </h3>
                <p className="mt-1 line-clamp-1 text-[13px] text-[#f6e3c0]/75">
                  {sceneTagline(featured, lang)}
                </p>
              </div>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gold text-[#3d100c] shadow-xl transition-transform group-hover:scale-110">
                <Play className="h-6 w-6 translate-x-0.5" />
              </span>
            </div>
          </div>
        </button>
      )}

      {rest.length > 0 && (
        <>
          <h3 className="mb-3 mt-7 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t(UI.cinema.allStories)}
          </h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {rest.map((story) => (
              <button
                key={story.id}
                type="button"
                onClick={() => onPlay(story)}
                className="group relative overflow-hidden rounded-2xl border border-border text-left shadow-sm transition-all hover:border-gold/40 hover:shadow-lg"
                aria-label={`${t(UI.cinema.play)} ${sceneTitle(story, lang)}`}
              >
                <div className="relative aspect-[9/12] overflow-hidden">
                  <img
                    src={story.cover}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3.5">
                    <h4 className="text-[15px] font-bold leading-tight text-white">
                      {sceneTitle(story, lang)}
                    </h4>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-white/65">
                      {sceneTagline(story, lang)}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] font-medium text-gold">
                      <Clock className="h-3 w-3" />
                      {formatDuration(storyDuration(story, lang))} min · {story.chapter}
                      {lang === "hi" ? " अध्याय" : " Ch."}
                    </div>
                  </div>
                  <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
                    <Play className="h-4 w-4 translate-x-0.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <p className="mt-6 text-center text-[11px] text-muted-foreground/70">
        {t(UI.cinema.footer)}
      </p>
    </div>
  );
}
