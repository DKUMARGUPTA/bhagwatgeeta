"use client";

import { useTheme } from "next-themes";
import { Moon, Settings, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LotusMark } from "./motifs";
import { HelpControl } from "./HelpDialog";
import { useGitaStore } from "@/lib/gita/store";
import { APP_NAME, APP_NAME_EN } from "@/lib/gita/config";

export function Header({ onSettings }: { onSettings: () => void }) {
  const lang = useGitaStore((s) => s.lang);
  const setLang = useGitaStore((s) => s.setLang);
  const setTheme = useGitaStore((s) => s.setTheme);
  const { resolvedTheme } = useTheme();

  const isDark = resolvedTheme === "dark";

  function toggleTheme() {
    const dark = document.documentElement.classList.contains("dark");
    setTheme(dark ? "light" : "dark");
  }

  return (
    <header className="header-hairline shrink-0 border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-saffron/25 to-sindoor/20 ring-1 ring-saffron/30">
            <LotusMark className="h-7 w-7" />
          </span>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate font-devanagari text-[15px] font-semibold sm:text-lg sm:tracking-wide">
              {lang === "hi" ? APP_NAME : APP_NAME_EN}
            </h1>
            <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
              {lang === "hi" ? "श्लोक · कथा · आज का उदाहरण" : "Verse · Story · Modern example"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Persistent care control — one tap from every view, independent
              of crisis detection (FIX PASS 2 Task 0d). */}
          <HelpControl />
          <Button
            variant="outline"
            size="sm"
            className="h-9 min-w-12 rounded-full px-3 text-xs font-semibold"
            onClick={() => setLang(lang === "hi" ? "en" : "hi")}
            aria-label={lang === "hi" ? "Switch to English" : "हिन्दी में बदलें"}
          >
            {lang === "hi" ? "EN" : "हिं"}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-full"
            onClick={toggleTheme}
            aria-label="Theme / थीम"
          >
            <Sun className="hidden h-4 w-4 dark:block" />
            <Moon className="h-4 w-4 dark:hidden" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-full"
            onClick={onSettings}
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
