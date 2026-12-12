"use client";

import { useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShlokaCard } from "./ShlokaCard";
import { ComicStrip } from "./comics/ComicStrip";
import { useContent } from "./ContentProvider";
import { UI, useT } from "@/lib/gita/strings";
import { verseRef } from "@/lib/gita/text";
import type { GitaStory } from "@/lib/gita/types";

export function VerseSheet({
  verseId,
  onClose,
  onOpenVerse,
}: {
  verseId: string | null;
  onClose: () => void;
  onOpenVerse?: (id: string) => void;
}) {
  const { verses, index } = useContent();
  const { lang, t } = useT();

  const verse = useMemo(() => verses.find((v) => v.id === verseId) ?? null, [verses, verseId]);
  const chapterMeta = verse ? index?.chapters.find((c) => c.chapter === verse.chapter) : null;
  const related = useMemo(
    () =>
      verse
        ? verse.related
            .map((id) => verses.find((v) => v.id === id))
            .filter((v): v is NonNullable<typeof v> => Boolean(v))
            .slice(0, 3)
        : [],
    [verse, verses]
  );

  return (
    <Dialog open={Boolean(verse)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-2xl gap-0 overflow-y-auto rounded-2xl p-0" aria-describedby={undefined}>
        <div className="p-4 sm:p-5">
          {verse && (
            <>
              <DialogHeader className="mb-3 text-left">
                <DialogTitle className="text-base font-semibold">
                  {verseRef(verse, lang)}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {lang === "hi" ? chapterMeta?.title_hi : chapterMeta?.title_en}
                  {" · "}
                  {verse.speaker}
                </DialogDescription>
              </DialogHeader>

              <ShlokaCard verse={verse} showContext className="shadow-none" />

              <ComicStrip verse={verse} stacked className="mt-5" />

              {related.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    {t(UI.chat.suggested)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {related.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => (onOpenVerse ? onOpenVerse(v.id) : undefined)}
                        className="rounded-full border border-border px-3 py-1.5 text-[11px] font-normal text-foreground transition-colors hover:border-saffron/50 hover:bg-saffron/10"
                      >
                        {verseRef(v, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function StorySheet({
  story,
  onClose,
  onOpenVerse,
}: {
  story: GitaStory | null;
  onClose: () => void;
  onOpenVerse: (id: string) => void;
}) {
  const { lang, t } = useT();
  const labels: Record<string, { hi: string; en: string }> = {
    gita_context: { hi: "गीता का कथा-संदर्भ", en: "Gita narrative context" },
    mahabharata: { hi: "महाभारत से", en: "From the Mahabharata" },
    modern: { hi: "आज का उदाहरण", en: "Modern illustration" },
  };

  return (
    <Dialog open={Boolean(story)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6" aria-describedby={undefined}>
        {story && (
          <>
            <DialogHeader className="text-left">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="h-6 rounded-full border-saffron/40 text-[10px] font-normal text-saffron"
                >
                  {(labels[story.source_type] ?? labels.modern)[lang]}
                </Badge>
              </div>
              <DialogTitle className="text-lg font-semibold leading-snug">
                {story.title}
              </DialogTitle>
              <DialogDescription className="text-[11px]">
                {story.source_note}
              </DialogDescription>
            </DialogHeader>

            <p className="mt-4 whitespace-pre-line text-[14px] leading-7 text-foreground/90">
              {story.text_hi}
            </p>

            {story.source_type === "modern" && (
              <p className="mt-3 rounded-xl border border-dashed border-border bg-muted/50 p-3 text-[11px] leading-5 text-muted-foreground">
                {t(UI.stories.honestLabel)}
              </p>
            )}

            <div className="mt-5">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {t(UI.stories.versesInStory)}
              </p>
              <div className="flex flex-wrap gap-2">
                {story.verse_ids.map((id) => {
                  const [c, v] = id.split(".");
                  return (
                    <Button
                      key={id}
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-full px-3 text-[11px]"
                      onClick={() => {
                        onClose();
                        onOpenVerse(id);
                      }}
                    >
                      {verseRef({ chapter: Number(c), verse: Number(v) }, lang)}
                    </Button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
