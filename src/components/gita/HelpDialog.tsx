"use client";

/**
 * Persistent "सहायता" care control (FIX PASS 2, Task 0d — safety in depth).
 *
 * Reachable in ONE tap from every view: the trigger lives in the Header, which
 * is always mounted above all views. It is fully independent of crisis
 * detection — a user who never types a crisis phrase still gets the care block
 * with the Tele-MANAS helplines and the emergency number.
 */

import { useState } from "react";
import { HeartHandshake, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { buildSafetyBlock } from "@/lib/gita/safety";
import { UI, useT } from "@/lib/gita/strings";
import { useGitaStore } from "@/lib/gita/store";

export function HelpControl() {
  const [open, setOpen] = useState(false);
  const lang = useGitaStore((s) => s.lang);
  const { t } = useT();
  const block = buildSafetyBlock(lang);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-9 shrink-0 gap-1.5 rounded-full px-3 text-xs font-semibold"
        onClick={() => setOpen(true)}
        aria-label={t(UI.help.button)}
        aria-haspopup="dialog"
      >
        <HeartHandshake className="h-4 w-4 text-destructive" aria-hidden="true" />
        <span>{t(UI.help.button)}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[92dvh] max-w-md overflow-y-auto rounded-2xl"
          aria-describedby={undefined}
        >
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <HeartHandshake className="h-5 w-5 text-destructive" aria-hidden="true" />
              {t(UI.help.title)}
            </DialogTitle>
          </DialogHeader>

          <p className="text-[13px] leading-6 text-foreground/90">{t(UI.help.intro)}</p>
          <p className="text-[13px] leading-6 text-muted-foreground">{block.care}</p>

          <div className="mt-1 space-y-2">
            {block.helplines.map((line) => (
              <a
                key={line.id}
                href={`tel:${line.number}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-background/80 px-3 py-2.5 transition-colors hover:bg-destructive/10"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-medium">
                    {lang === "hi" ? line.label_hi : line.label_en}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    {line.url ? line.url : `${t(UI.chat.verifiedLabel)} ${line.verifiedOn}`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-[12px] font-semibold text-white">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  {line.number}
                </span>
              </a>
            ))}
          </div>

          <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{t(UI.chat.disclaimer)}</p>

          <Button variant="outline" className="mt-1 w-full" onClick={() => setOpen(false)}>
            {t(UI.help.close)}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
