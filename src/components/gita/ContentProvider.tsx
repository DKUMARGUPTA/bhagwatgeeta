"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAux, getIndex, getAllVerses, type GitaAux } from "@/lib/gita/content";
import { getSearchIndex, type VerseSearchIndex } from "@/lib/gita/search";
import type { GitaIndex, GitaStory, GitaVerse } from "@/lib/gita/types";

interface ContentContextValue {
  ready: boolean;
  error: string | null;
  index: GitaIndex | null;
  verses: GitaVerse[];
  stories: GitaStory[];
  aux: GitaAux | null;
  search: VerseSearchIndex | null;
  reload: () => void;
}

const ContentContext = createContext<ContentContextValue>({
  ready: false,
  error: null,
  index: null,
  verses: [],
  stories: [],
  aux: null,
  search: null,
  reload: () => {},
});

export function ContentProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<ContentContextValue, "reload">>({
    ready: false,
    error: null,
    index: null,
    verses: [],
    stories: [],
    aux: null,
    search: null,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, ready: false, error: null }));

    (async () => {
      try {
        const [index, verses, aux] = await Promise.all([getIndex(), getAllVerses(), getAux()]);
        if (cancelled) return;
        // Chat index excludes fallback verses (ADDENDUM v2 §3.2): Read, Sheets
        // and Saved keep the full list via `verses`.
        const chatVerses = verses.filter((v) => v.meta_status !== "fallback");
        setState({
          ready: true,
          error: null,
          index,
          verses,
          stories: aux.stories.stories,
          aux,
          search: getSearchIndex(chatVerses),
        });
      } catch (err) {
        if (cancelled) return;
        setState((s) => ({
          ...s,
          ready: true,
          error: err instanceof Error ? err.message : "Content failed to load",
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  const value = useMemo<ContentContextValue>(() => ({ ...state, reload }), [state, reload]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentContextValue {
  return useContext(ContentContext);
}
