"use client";

import { useState } from "react";
import { Bookmark, CalendarCheck, NotebookPen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { LotusMark } from "./motifs";
import { useContent } from "./ContentProvider";
import { UI, useT } from "@/lib/gita/strings";
import { useGitaStore } from "@/lib/gita/store";
import { verseRef } from "@/lib/gita/text";
import { meaningText } from "@/lib/gita/verseText";
import { cn } from "@/lib/utils";

export function SavedView({ onOpenVerse }: { onOpenVerse: (id: string) => void }) {
  const { verses } = useContent();
  const { lang, t } = useT();
  const bookmarks = useGitaStore((s) => s.bookmarks);
  const journal = useGitaStore((s) => s.journal);
  const streak = useGitaStore((s) => s.streak);
  const addJournal = useGitaStore((s) => s.addJournal);
  const removeJournal = useGitaStore((s) => s.removeJournal);
  const toggleBookmark = useGitaStore((s) => s.toggleBookmark);

  const [text, setText] = useState("");

  function handleAdd() {
    if (!text.trim()) return;
    addJournal(text);
    setText("");
    toast.success(t(UI.saved.added));
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 sm:py-8">
      <header className="mb-5 space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{t(UI.saved.title)}</h2>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarCheck className="h-4 w-4 text-saffron" />
          <span>
            {streak} {t(UI.saved.days)} · {t(UI.saved.streakLabel)}
          </span>
        </div>
      </header>

      <Tabs defaultValue="bookmarks" className="gap-4">
        <TabsList className="grid w-full grid-cols-2 rounded-xl">
          <TabsTrigger value="bookmarks" className="rounded-lg text-xs sm:text-sm">
            <Bookmark className="mr-1.5 h-3.5 w-3.5" />
            {t(UI.saved.bookmarks)}
            <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[10px]">{bookmarks.length}</span>
          </TabsTrigger>
          <TabsTrigger value="journal" className="rounded-lg text-xs sm:text-sm">
            <NotebookPen className="mr-1.5 h-3.5 w-3.5" />
            {t(UI.saved.journal)}
            <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[10px]">{journal.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="bookmarks" className="space-y-3">
          {bookmarks.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-5 w-5" />}
              title={t(UI.saved.emptyBookmarks)}
              body={t(UI.saved.emptyBookmarksBody)}
            />
          ) : (
            bookmarks.map((b) => {
              const verse = verses.find((v) => v.id === b.verseId);
              if (!verse) return null;
              return (
                <div
                  key={b.verseId}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-saffron/40"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onOpenVerse(verse.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="rounded-lg bg-saffron/10 px-2 py-1 text-[10px] font-semibold text-saffron">
                      {verseRef(verse, lang)}
                    </span>
                    <p className="shloka-text mt-2 line-clamp-2 text-[15px] leading-[1.9] text-foreground/90">
                      {verse.sanskrit.split("\n")[0]}
                    </p>
                    <p className="mt-1 line-clamp-1 text-[12px] text-muted-foreground">{meaningText(verse, lang)}</p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      toggleBookmark(verse.id);
                      toast.success(t(UI.common.followupsUnsaved));
                    }}
                    aria-label={t(UI.common.removeBookmark)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="journal" className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t(UI.saved.journalPlaceholder)}
              rows={3}
              className="min-h-24 resize-none rounded-xl text-sm leading-6"
            />
            <div className="mt-3 flex justify-end">
              <Button size="sm" className="rounded-full px-4" onClick={handleAdd} disabled={!text.trim()}>
                {t(UI.saved.addReflection)}
              </Button>
            </div>
          </div>

          {journal.length === 0 ? (
            <EmptyState
              icon={<NotebookPen className="h-5 w-5" />}
              title={t(UI.saved.emptyJournal)}
              body={t(UI.saved.emptyJournalBody)}
            />
          ) : (
            journal.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-saffron">{entry.date}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full text-muted-foreground hover:text-destructive"
                    onClick={() => removeJournal(entry.id)}
                    aria-label={t(UI.common.close)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-foreground/90">
                  {entry.text}
                </p>
              </article>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-saffron/10 text-saffron">
        {icon}
      </span>
      <LotusMark className="mt-3 h-6 w-6 opacity-50" />
      <p className="mt-2 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-[12px] leading-5 text-muted-foreground">{body}</p>
    </div>
  );
}
