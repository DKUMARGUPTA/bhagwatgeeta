"use client";

import { BookOpen, Bookmark, Clapperboard, Home, MessageCircle, ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";
import { UI, useT } from "@/lib/gita/strings";

export type View = "home" | "chat" | "read" | "animate" | "stories" | "saved";

export function BottomNav({
  view,
  onChange,
}: {
  view: View;
  onChange: (view: View) => void;
}) {
  const { t } = useT();

  const items: Array<{ id: View; icon: typeof Home; label: { hi: string; en: string } }> = [
    { id: "home", icon: Home, label: UI.nav.home },
    { id: "chat", icon: MessageCircle, label: UI.nav.chat },
    { id: "read", icon: BookOpen, label: UI.nav.read },
    { id: "animate", icon: Clapperboard, label: UI.nav.animate },
    { id: "stories", icon: ScrollText, label: UI.nav.stories },
    { id: "saved", icon: Bookmark, label: UI.nav.saved },
  ];

  return (
    <nav aria-label="Primary" className="mx-auto w-full max-w-5xl">
      <ul className="flex items-stretch justify-between gap-1 px-2 pb-[env(safe-area-inset-bottom)] sm:px-6">
        {items.map((item) => {
          const active = view === item.id;
          const Icon = item.icon;
          return (
            <li key={item.id} className="flex-1">
              <button
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors sm:text-xs",
                  active ? "text-saffron" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-12 place-items-center rounded-full transition-all duration-200",
                    active ? "bg-saffron/15 ring-1 ring-saffron/30" : "group-hover:bg-muted"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.8} />
                </span>
                <span className="leading-none">{t(item.label)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
