"use client";

import { BottomNav, type View } from "./BottomNav";
import { UI, useT } from "@/lib/gita/strings";

export function Footer({
  view,
  onChange,
}: {
  view: View;
  onChange: (view: View) => void;
}) {
  const { t } = useT();
  return (
    <footer className="shrink-0 bg-gradient-to-t from-background via-background/85 to-transparent">
      <div className="mx-auto w-full max-w-5xl">
        <p className="px-4 pt-2 text-center text-[10px] leading-relaxed text-muted-foreground sm:px-6 sm:text-[11px]">
          {t(UI.chat.disclaimer)} · {t(UI.home.offlineBadge)}
        </p>
        <div className="pt-0.5">
          <BottomNav view={view} onChange={onChange} />
        </div>
      </div>
    </footer>
  );
}
