"use client";

import { BookOpen, Feather, Landmark, Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useContent } from "./ContentProvider";
import { StoryMiniArt } from "./comics/ComicStrip";
import { UI, useT } from "@/lib/gita/strings";
import { verseRef } from "@/lib/gita/text";
import type { GitaStory } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

const SOURCE_STYLE: Record<string, { icon: typeof Sparkles; className: string }> = {
  gita_context: { icon: Sparkles, className: "bg-saffron/10 text-saffron" },
  mahabharata: { icon: Landmark, className: "bg-gold/20 text-saffron" },
  modern: { icon: Feather, className: "bg-muted text-muted-foreground" },
};

export function StoriesView({
  onOpenStory,
  onOpenVerse,
}: {
  onOpenStory: (story: GitaStory) => void;
  onOpenVerse: (id: string) => void;
}) {
  const { ready, stories } = useContent();
  const { lang, t } = useT();

  if (!ready) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-1/2" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 sm:py-8">
      <header className="mb-5 space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{t(UI.stories.title)}</h2>
        <p className="text-sm text-muted-foreground">{t(UI.stories.subtitle)}</p>
      </header>

      <div className="space-y-3">
        {stories.map((story) => {
          const style = SOURCE_STYLE[story.source_type] ?? SOURCE_STYLE.modern;
          const Icon = style.icon;
          const label =
            story.source_type === "gita_context"
              ? { hi: "गीता का कथा-संदर्भ", en: "Gita narrative context" }
              : story.source_type === "mahabharata"
                ? { hi: "महाभारत से", en: "From the Mahabharata" }
                : { hi: "आज का उदाहरण", en: "Modern illustration" };

          return (
            <article
              key={story.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenStory(story)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenStory(story);
                }
              }}
              className="group cursor-pointer overflow-hidden rounded-2xl border-2 border-[#26130a] bg-card transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-0"
              style={{ boxShadow: "3px 3px 0 rgba(38,19,10,0.8)" }}
            >
              <StoryMiniArt story={story} />
              <div className="p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", style.className)}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold leading-snug">{story.title}</h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {label[lang]}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-3 text-[13px] leading-6 text-muted-foreground">
                    {story.text_hi}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {story.verse_ids.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenVerse(id);
                        }}
                        className="rounded-full border border-border px-2.5 py-1 text-[10px] font-medium text-saffron transition-colors hover:bg-saffron/10"
                      >
                        {verseRef({ chapter: Number(id.split(".")[0]), verse: Number(id.split(".")[1]) }, lang)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenStory(story);
                      }}
                      className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-saffron transition-opacity hover:opacity-80"
                    >
                      <BookOpen className="h-3 w-3" />
                      {t(UI.stories.readStory)}
                    </button>
                  </div>
                </div>
              </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
