"use client";

import { useMemo, useState } from "react";
import { Clapperboard, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScenePlayer } from "./anim/ScenePlayer";
import { useContent } from "./ContentProvider";
import { UI, useT } from "@/lib/gita/strings";
import { verseRef } from "@/lib/gita/text";
import type { GitaVerse } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

export function AnimateView({
  initialVerseId,
  onOpenVerse,
}: {
  initialVerseId: string | null;
  onOpenVerse: (id: string) => void;
}) {
  const { ready, verses } = useContent();
  const { lang, t } = useT();
  const [selected, setSelected] = useState<string | null>(initialVerseId);
  const [lastInitial, setLastInitial] = useState<string | null>(initialVerseId);
  // Adjust state when the parent hands us a new verse (React-approved pattern).
  if (initialVerseId !== lastInitial) {
    setLastInitial(initialVerseId);
    if (initialVerseId) setSelected(initialVerseId);
  }

  const featured = useMemo(() => verses.filter((v) => v.scene), [verses]);
  const verse = useMemo(
    () => (selected ? verses.find((v) => v.id === selected) ?? null : null),
    [selected, verses]
  );

  if (!ready) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      <header className="mb-5 space-y-1">
        <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Clapperboard className="h-5 w-5 text-saffron" />
          {lang === "hi" ? "श्लोक से दृश्य" : "Shloka to Scene"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {lang === "hi"
            ? "हर श्लोक का दृश्य आपके ही डिवाइस पर बनता है — SVG, गति और शब्द-प्रकाशन। कोई AI नहीं, कोई इंटरनेट नहीं।"
            : "Every scene is composed on your device — SVG, motion and word reveals. No AI, no internet."}
        </p>
      </header>

      {verse ? (
        <section className="mb-6 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-saffron">
                {verse.speaker}
              </p>
              <p className="text-sm font-semibold">{verseRef(verse, lang)}</p>
            </div>
            {verse.scene && (
              <span className="inline-flex items-center gap-1 rounded-full bg-saffron/10 px-2.5 py-1 text-[10px] font-medium text-saffron">
                <Sparkles className="h-3 w-3" />
                {lang === "hi" ? "हस्तलिखित दृश्य" : "Hand-authored"}
              </span>
            )}
          </div>
          <ScenePlayer key={verse.id} verse={verse} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => onOpenVerse(verse.id)}>
              {lang === "hi" ? "पूरा श्लोक पढ़ें" : "Read full verse"}
            </Button>
          </div>
        </section>
      ) : (
        <section className="mb-6 rounded-2xl border border-dashed border-border p-6 text-center">
          <Wand2 className="mx-auto h-6 w-6 text-saffron" />
          <p className="mt-2 text-sm font-medium">
            {lang === "hi" ? "कोई श्लोक चुनिए — दृश्य बन जाएगा।" : "Pick a verse — the scene will compose itself."}
          </p>
        </section>
      )}

      {featured.length > 0 && (
        <section className="mb-5">
          <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {lang === "hi" ? "हस्तलिखित दृश्य" : "Hand-authored scenes"}
          </h3>
          <div className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {featured.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelected(v.id)}
                className={cn(
                  "shrink-0 rounded-2xl border p-3 text-left transition-all",
                  selected === v.id
                    ? "border-saffron/60 bg-saffron/10"
                    : "border-border bg-card hover:border-saffron/40"
                )}
              >
                <span className="text-[10px] font-semibold text-saffron">{verseRef(v, lang)}</span>
                <p className="shloka-text mt-1 max-w-[180px] truncate text-[13px] text-foreground/85">
                  {v.sanskrit.split("\n")[0]}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {lang === "hi" ? "सभी श्लोक" : "All verses"}
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {verses.map((v) => (
            <VerseCard key={v.id} verse={v} lang={lang} active={selected === v.id} onSelect={setSelected} />
          ))}
        </div>
      </section>
    </div>
  );
}

function VerseCard({
  verse,
  lang,
  active,
  onSelect,
}: {
  verse: GitaVerse;
  lang: "hi" | "en";
  active: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(verse.id)}
      className={cn(
        "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
        active ? "border-saffron/60 bg-saffron/10" : "border-border bg-card hover:border-saffron/40"
      )}
    >
      <span className="shrink-0 rounded-lg bg-saffron/10 px-2 py-1 text-[10px] font-semibold text-saffron">
        {verseRef(verse, lang)}
      </span>
      <span className="shloka-text min-w-0 flex-1 truncate text-[13px] text-foreground/85">
        {verse.sanskrit.split("\n")[0]}
      </span>
      {verse.scene && <Sparkles className="h-3.5 w-3.5 shrink-0 text-saffron/80" />}
    </button>
  );
}
