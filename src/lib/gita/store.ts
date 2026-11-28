"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { idbDelete, idbGet, idbSet } from "./idb";
import { STORAGE_KEYS } from "./config";

export interface Bookmark {
  verseId: string;
  savedAt: string;
}

export interface JournalEntry {
  id: string;
  date: string;
  text: string;
  verseId?: string;
  createdAt: string;
}

export type Lang = "hi" | "en";
export type ThemeMode = "light" | "dark" | "system";
export type FontScale = 0 | 1 | 2;

interface GitaState {
  hydrated: boolean;
  lang: Lang;
  theme: ThemeMode;
  fontScale: FontScale;
  ttsRate: number;
  ttsGender: "female" | "male";
  aiPolish: boolean;
  aiKey: string;
  bookmarks: Bookmark[];
  journal: JournalEntry[];
  lastVisit: string | null;
  streak: number;
  setHydrated: () => void;
  setLang: (lang: Lang) => void;
  setTheme: (theme: ThemeMode) => void;
  setFontScale: (scale: FontScale) => void;
  setTtsRate: (rate: number) => void;
  setTtsGender: (gender: "female" | "male") => void;
  setAiPolish: (on: boolean) => void;
  setAiKey: (key: string) => void;
  toggleBookmark: (verseId: string) => boolean;
  isBookmarked: (verseId: string) => boolean;
  addJournal: (text: string, verseId?: string) => void;
  removeJournal: (id: string) => void;
  touchVisit: () => void;
  exportData: () => string;
  importData: (json: string) => boolean;
  resetAll: () => void;
}

const idbStateStorage: StateStorage = {
  getItem: async (name) => {
    const value = await idbGet<string>("kv", name);
    return value ?? null;
  },
  setItem: async (name, value) => {
    await idbSet<string>("kv", name, value);
  },
  removeItem: async (name) => {
    await idbDelete("kv", name);
  },
};

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function makeId(): string {
  return `j-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useGitaStore = create<GitaState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      lang: "hi",
      theme: "system",
      fontScale: 1,
      ttsRate: 0.92,
      ttsGender: "female",
      aiPolish: false,
      aiKey: "",
      bookmarks: [],
      journal: [],
      lastVisit: null,
      streak: 0,

      setHydrated: () => set({ hydrated: true }),

      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      setFontScale: (fontScale) => set({ fontScale }),
      setTtsRate: (ttsRate) => set({ ttsRate }),
      setTtsGender: (ttsGender) => set({ ttsGender }),
      setAiPolish: (aiPolish) => set({ aiPolish }),
      setAiKey: (aiKey) => set({ aiKey }),

      toggleBookmark: (verseId) => {
        const exists = get().bookmarks.some((b) => b.verseId === verseId);
        if (exists) {
          set({ bookmarks: get().bookmarks.filter((b) => b.verseId !== verseId) });
          return false;
        }
        set({ bookmarks: [...get().bookmarks, { verseId, savedAt: new Date().toISOString() }] });
        return true;
      },

      isBookmarked: (verseId) => get().bookmarks.some((b) => b.verseId === verseId),

      addJournal: (text, verseId) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const entry: JournalEntry = {
          id: makeId(),
          date: todayKey(),
          text: trimmed,
          verseId,
          createdAt: new Date().toISOString(),
        };
        set({ journal: [entry, ...get().journal] });
      },

      removeJournal: (id) => set({ journal: get().journal.filter((j) => j.id !== id) }),

      touchVisit: () => {
        const state = get();
        const today = todayKey();
        if (state.lastVisit === today) return;
        const streak = state.lastVisit === yesterdayKey() ? state.streak + 1 : 1;
        set({ lastVisit: today, streak });
      },

      exportData: () => {
        const s = get();
        return JSON.stringify(
          {
            app: "gita-sarathi",
            version: 1,
            exportedAt: new Date().toISOString(),
            lang: s.lang,
            theme: s.theme,
            fontScale: s.fontScale,
            ttsRate: s.ttsRate,
            ttsGender: s.ttsGender,
            bookmarks: s.bookmarks,
            journal: s.journal,
            streak: s.streak,
          },
          null,
          2
        );
      },

      importData: (json) => {
        try {
          const parsed = JSON.parse(json) as Partial<GitaState> & { app?: string };
          if (parsed.app !== "gita-sarathi") return false;
          set({
            lang: parsed.lang ?? get().lang,
            theme: parsed.theme ?? get().theme,
            fontScale: parsed.fontScale ?? get().fontScale,
            ttsRate: typeof parsed.ttsRate === "number" ? parsed.ttsRate : get().ttsRate,
            ttsGender: parsed.ttsGender ?? get().ttsGender,
            bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : get().bookmarks,
            journal: Array.isArray(parsed.journal) ? parsed.journal : get().journal,
            streak: typeof parsed.streak === "number" ? parsed.streak : get().streak,
          });
          return true;
        } catch {
          return false;
        }
      },

      resetAll: () =>
        set({
          lang: "hi",
          theme: "system",
          fontScale: 1,
          ttsRate: 0.92,
          ttsGender: "female",
          aiPolish: false,
          aiKey: "",
          bookmarks: [],
          journal: [],
          lastVisit: null,
          streak: 0,
        }),
    }),
    {
      name: STORAGE_KEYS.app,
      storage: createJSONStorage(() => idbStateStorage),
      version: 1,
      partialize: (state) => ({
        lang: state.lang,
        theme: state.theme,
        fontScale: state.fontScale,
        ttsRate: state.ttsRate,
        ttsGender: state.ttsGender,
        aiPolish: state.aiPolish,
        aiKey: state.aiKey,
        bookmarks: state.bookmarks,
        journal: state.journal,
        lastVisit: state.lastVisit,
        streak: state.streak,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    }
  )
);

/** Root font size for the reading scale setting. */
export const FONT_SCALE_PX: Record<FontScale, number> = { 0: 15, 1: 17, 2: 19 };
