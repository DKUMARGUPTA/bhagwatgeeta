"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { LotusMark } from "./motifs";
import { useContent } from "./ContentProvider";
import { UI, useT } from "@/lib/gita/strings";
import { verseRef } from "@/lib/gita/text";
import { meaningText } from "@/lib/gita/verseText";
import type { GitaVerse } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

export function ReadView({
  initialChapter,
  onOpenVerse,
}: {
  initialChapter: number | null;
  onOpenVerse: (id: string) => void;
}) {
  const { ready, index, verses, search, aux } = useContent();
  const { lang, t } = useT();
  const [selected, setSelected] = useState<number | null>(initialChapter);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string | null>(null);

  const filterChips = useMemo(
    () => ["anger", "fear", "grief", "anxiety", "loneliness", "confusion", "restlessness", "jealousy"],
    []
  );

  const emotionLabel = (key: string) => {
    const def = aux?.synonyms.emotions[key];
    if (!def) return key;
    return lang === "hi" ? def.label_hi : def.label_en;
  };

  const chapterVerses = useMemo(
    () =>
      selected === null
        ? []
        : verses.filter(
            (v) => v.chapter === selected && (filter === null || v.emotions.includes(filter))
          ),
    [verses, selected, filter]
  );

  const results = useMemo(() => {
    const q = query.trim();
    if (!q || !search) return [] as GitaVerse[];
    return search
      .search(q, { limit: 24, emotion: filter, prefixExpansion: true })
      .filter((r) => filter === null || r.verse.emotions.includes(filter))
      .map((r) => r.verse);
  }, [query, search, filter]);

  if (!ready) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-2/3" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const chapterMeta = selected !== null ? index?.chapters.find((c) => c.chapter === selected) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      {selected === null ? (
        <div className="space-y-6">
          <header className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">{t(UI.read.title)}</h2>
            <p className="text-sm text-muted-foreground">{t(UI.read.subtitle)}</p>
          </header>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(UI.common.search)}
              className="h-11 rounded-2xl pl-10 text-sm"
              aria-label={t(UI.common.search)}
            />
          </div>

          {query.trim() ? (
            <section className="space-y-3" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {results.length} {t(UI.common.verses)}
                </p>
                {filter && (
                  <button
                    type="button"
                    onClick={() => setFilter(null)}
                    className="text-[11px] font-medium text-saffron"
                  >
                    {emotionLabel(filter)} ×
                  </button>
                )}
              </div>
              <div className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                {filterChips.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(filter === key ? null : key)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors",
                      filter === key
                        ? "border-saffron/60 bg-saffron/15 text-saffron"
                        : "border-border bg-card text-muted-foreground hover:border-saffron/40"
                    )}
                  >
                    {emotionLabel(key)}
                  </button>
                ))}
              </div>
              {results.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  {t(UI.common.noResults)}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {results.map((v) => (
                    <VerseListItem key={v.id} verse={v} onOpen={onOpenVerse} />
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label={t(UI.read.title)}>
              {(index?.chapters ?? []).map((ch) => (
                <button
                  key={ch.chapter}
                  type="button"
                  disabled={!ch.available}
                  onClick={() => setSelected(ch.chapter)}
                  className={cn(
                    "group relative flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all",
                    ch.available
                      ? "border-border bg-card hover:-translate-y-0.5 hover:border-saffron/50 hover:shadow-md"
                      : "cursor-not-allowed border-dashed border-border/70 bg-muted/40 opacity-60"
                  )}
                >
                  <span className="text-[11px] font-medium text-saffron">
                    {t(UI.common.chapter)} {ch.chapter}
                  </span>
                  <span className="text-[14px] font-medium leading-snug">
                    {lang === "hi" ? ch.title_hi : ch.title_en}
                  </span>
                  <span className="mt-auto text-[11px] text-muted-foreground">
                    {ch.available ? `${ch.total_verses} ${t(UI.common.verses)}` : t(UI.read.comingSoon)}
                  </span>
                  {ch.available && (
                    <span className="absolute right-3 top-3 text-saffron opacity-0 transition-opacity group-hover:opacity-100">
                      <BookOpen className="h-4 w-4" />
                    </span>
                  )}
                </button>
              ))}
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t(UI.common.back)}
          </button>

          <header className="rounded-2xl border border-border bg-card p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-saffron">
              {t(UI.common.chapter)} {chapterMeta?.chapter}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
              {lang === "hi" ? chapterMeta?.title_hi : chapterMeta?.title_en}
            </h2>
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
              {chapterMeta?.summary_hi}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <LotusMark className="h-4 w-4 opacity-70" />
              <span className="text-[11px] text-muted-foreground">
                {chapterVerses.length} {t(UI.common.verses)} · {t(UI.read.available)}
              </span>
            </div>
            <div className="hide-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {filterChips.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(filter === key ? null : key)}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors",
                    filter === key
                      ? "border-saffron/60 bg-saffron/15 text-saffron"
                      : "border-border bg-muted/50 text-muted-foreground hover:border-saffron/40"
                  )}
                >
                  {emotionLabel(key)}
                </button>
              ))}
            </div>
          </header>

          <div className="space-y-3">
            {chapterVerses.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                {t(UI.common.noResults)}
              </p>
            ) : (
              chapterVerses.map((v) => (
                <VerseListItem key={v.id} verse={v} onOpen={onOpenVerse} detailed />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function VerseListItem({
  verse,
  onOpen,
  detailed = false,
}: {
  verse: GitaVerse;
  onOpen: (id: string) => void;
  detailed?: boolean;
}) {
  const firstLine = verse.sanskrit.split("\n")[0];
  const { aux } = useContent();
  const { lang } = useT();
  const emotionLabel = (key: string) => {
    const def = aux?.synonyms.emotions[key];
    if (!def) return key;
    return lang === "hi" ? def.label_hi : def.label_en;
  };
  return (
    <button
      type="button"
      onClick={() => onOpen(verse.id)}
      className="group w-full rounded-2xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-saffron/50 hover:shadow-md"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 rounded-lg bg-saffron/10 px-2 py-1 text-[10px] font-semibold text-saffron">
          {verseRef(verse, lang)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="shloka-text line-clamp-2 text-[15px] leading-[1.9] text-foreground/90">
            {firstLine}
          </p>
          {detailed && (
            <p className="mt-1.5 line-clamp-2 text-[12px] leading-5 text-muted-foreground">
              {meaningText(verse, lang)}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {verse.emotions.slice(0, 2).map((e) => (
              <span
                key={e}
                className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
              >
                {emotionLabel(e)}
              </span>
            ))}
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-medium text-saffron opacity-0 transition-opacity group-hover:opacity-100">
              <Sparkles className="h-3 w-3" />
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}
