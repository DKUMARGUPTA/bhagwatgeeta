"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { ContentProvider } from "./ContentProvider";
import { HomeView } from "./HomeView";
import { ChatView } from "./ChatView";
import { ReadView } from "./ReadView";
import { CinemaView } from "./CinemaView";
import { StoriesView } from "./StoriesView";
import { SavedView } from "./SavedView";
import { SettingsView } from "./SettingsView";
import { VerseSheet, StorySheet } from "./Sheets";
import { CinemaPlayer } from "./cinema/CinemaPlayer";
import { loadCinema, type CinemaStory } from "@/lib/gita/cinema";
import type { View } from "./BottomNav";
import { FONT_SCALE_PX, useGitaStore } from "@/lib/gita/store";
import { requestChatSend } from "@/lib/gita/chatBridge";
import { UI, useT } from "@/lib/gita/strings";
import { useContent } from "./ContentProvider";
import type { GitaStory } from "@/lib/gita/types";
import { cn } from "@/lib/utils";

export function GitaApp() {
  const [view, setView] = useState<View>("home");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailStory, setDetailStory] = useState<GitaStory | null>(null);
  const [readChapter, setReadChapter] = useState<number | null>(null);
  const [cinemaStory, setCinemaStory] = useState<CinemaStory | null>(null);
  const [cinemaStories, setCinemaStories] = useState<CinemaStory[]>([]);
  const [cinemaLoading, setCinemaLoading] = useState(true);
  const [cinemaError, setCinemaError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { t } = useT();
  const hydrated = useGitaStore((s) => s.hydrated);
  const fontScale = useGitaStore((s) => s.fontScale);
  const lang = useGitaStore((s) => s.lang);
  const theme = useGitaStore((s) => s.theme);
  const touchVisit = useGitaStore((s) => s.touchVisit);
  const { setTheme } = useTheme();

  useEffect(() => {
    touchVisit();
  }, [touchVisit]);

  useEffect(() => {
    // Offline-first: register the service worker in production builds only,
    // so dev-server asset churn never poisons the cache.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${FONT_SCALE_PX[fontScale]}px`;
  }, [fontScale]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Load the cinema manifest once; it is a small static file that the
  // service worker caches, so replays work offline.
  useEffect(() => {
    let cancelled = false;
    loadCinema()
      .then((m) => {
        if (cancelled) return;
        setCinemaStories(m.stories);
        setCinemaLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setCinemaError(t(UI.cinema.loadError));
        setCinemaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const navigate = useCallback(
    (next: View) => {
      if (next === "read" && view !== "read") setReadChapter(null);
      setView(next);
    },
    [view]
  );

  const openVerse = useCallback((id: string) => setDetailId(id), []);

  // SEO deep links (from the static /chapter pages): open the verse sheet over Read
  const handleVerseLink = useCallback((id: string) => {
    setDetailId(id);
    setView("read");
  }, []);
  const handleChapterLink = useCallback((chapter: number) => {
    setReadChapter(chapter);
    setView("read");
  }, []);

  const openCinema = useCallback(
    (story: CinemaStory) => {
      setCinemaStory(story);
    },
    []
  );

  const openCinemaForVerse = useCallback(
    (verseId: string) => {
      const chapter = Number(verseId.split(".")[0]);
      const match =
        cinemaStories.find((s) => s.verse_ids.some((v) => v === verseId)) ??
        cinemaStories.find((s) => s.chapter === chapter);
      if (match) {
        setCinemaStory(match);
      } else {
        setView("cinema");
      }
    },
    [cinemaStories]
  );

  const ask = useCallback((query: string) => {
    requestChatSend(query);
    setView("chat");
  }, []);

  return (
    <ContentProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        {t(UI.a11y.skipToContent)}
      </a>
      <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        <Header onSettings={() => setSettingsOpen(true)} />

        <main id="main-content" className="min-h-0 flex-1">
          {/* Chat stays mounted so the conversation survives tab switches. */}
          <div className={cn("flex h-full min-h-0 flex-col", view !== "chat" && "hidden")}>
            <ChatView active={view === "chat"} onOpenVerse={openVerse} onOpenCinema={openCinemaForVerse} />
          </div>

          {view !== "chat" && (
            <div className="h-full overflow-y-auto overscroll-contain">
              {view === "home" && (
                <HomeView
                  onNavigate={navigate}
                  onAsk={ask}
                  onOpenVerse={openVerse}
                  onOpenChapter={(chapter) => {
                    setReadChapter(chapter);
                    setView("read");
                  }}
                  cinemaStories={cinemaStories}
                  onPlayCinema={openCinema}
                />
              )}
              {view === "read" && <ReadView initialChapter={readChapter} onOpenVerse={openVerse} />}
              {view === "cinema" && (
                <CinemaView
                  stories={cinemaStories}
                  loading={cinemaLoading}
                  error={cinemaError}
                  onPlay={openCinema}
                />
              )}
              {view === "stories" && (
                <StoriesView
                  onOpenStory={(story) => setDetailStory(story)}
                  onOpenVerse={openVerse}
                />
              )}
              {view === "saved" && <SavedView onOpenVerse={openVerse} />}
            </div>
          )}
        </main>

        <Footer view={view} onChange={navigate} />
      </div>

      <VerseSheet verseId={detailId} onClose={() => setDetailId(null)} onOpenVerse={openVerse} />
      <DeepLinkHandler onVerse={handleVerseLink} onChapter={handleChapterLink} />

      {cinemaStory && cinemaStories.length > 0 && (
        <CinemaPlayer
          story={cinemaStory}
          stories={cinemaStories}
          onOpenVerse={(id) => {
            setCinemaStory(null);
            setDetailId(id);
          }}
          onSelectStory={setCinemaStory}
          onClose={() => setCinemaStory(null)}
        />
      )}
      <StorySheet
        story={detailStory}
        onClose={() => setDetailStory(null)}
        onOpenVerse={(id) => {
          setDetailId(id);
          setView("read");
        }}
      />

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg" aria-describedby={undefined}>
          <SheetHeader className="border-b border-border/70 px-4 py-4 text-left sm:px-6">
            <SheetTitle className="text-base font-semibold">{t(UI.settings.title)}</SheetTitle>
          </SheetHeader>
          <SettingsView />
        </SheetContent>
      </Sheet>
    </ContentProvider>
  );
}

/**
 * SEO deep links: /?chapter=N and /?verse=ch.v from the static chapter pages.
 * Must live INSIDE ContentProvider so it sees the loaded verses; defers the
 * state change so the first paint stays synchronous (react-hooks rules).
 */
function DeepLinkHandler({
  onVerse,
  onChapter,
}: {
  onVerse: (id: string) => void;
  onChapter: (chapter: number) => void;
}) {
  const { verses } = useContent();
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current || verses.length === 0) return;
    const id = window.setTimeout(() => {
      firedRef.current = true;
      const q = new URLSearchParams(window.location.search);
      const vid = q.get("verse");
      const ch = Number(q.get("chapter"));
      if (vid && verses.some((v) => v.id === vid)) {
        onVerse(vid);
      } else if (Number.isInteger(ch) && ch >= 1 && ch <= 18) {
        onChapter(ch);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [verses, onVerse, onChapter]);

  return null;
}
