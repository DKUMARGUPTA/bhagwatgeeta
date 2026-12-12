"use client";

import { Footprints, ScrollText } from "lucide-react";
import type { GitaVerse, GitaStory } from "@/lib/gita/types";
import { useT } from "@/lib/gita/strings";
import { UI } from "@/lib/gita/strings";
import { cn } from "@/lib/utils";

/**
 * Shloka comic strip — illustrated comic panels (bundled art in /public/comics,
 * no runtime AI, no external images). Same verse → same comic. Every verse
 * field is read defensively: release data ships without dataset translations,
 * so panels only use fields guaranteed for all 701 verses (context blocks,
 * example_hi/en, action_step, Sanskrit + transliteration).
 */

const INK = "#26130a";

/**
 * Hard text cap for bubbles. CSS line-clamp alone can't be trusted here:
 * Chrome's new line-clamp paints a "peek" fragment of the next line below
 * the box, escaping overflow/clip wrappers. 105 Devanagari chars ≈ 4 lines
 * in the narrowest panel, so the CSS clamp never engages in practice.
 */
const BUBBLE_MAX_CHARS = 105;

function clampText(text: string, max = BUBBLE_MAX_CHARS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max).replace(/\s+\S*$/, "");
  return `${cut}…`;
}

type PanelKind = "battlefield" | "dilemma" | "counsel" | "modern";

const PANEL_IMG: Record<PanelKind, { src: string; altHi: string; altEn: string }> = {
  battlefield: {
    src: "/comics/panel-battlefield.webp",
    altHi: "कुरुक्षेत्र की रणभूमि — सूर्योदय में स्वर्ण रथ",
    altEn: "Kurukshetra battlefield at sunrise with a golden chariot",
  },
  dilemma: {
    src: "/comics/panel-dilemma.webp",
    altHi: "दुविधा में खड़ा अर्जुन — धनुष नीचे, बादल छाए",
    altEn: "Arjuna standing distressed with his bow lowered",
  },
  counsel: {
    src: "/comics/panel-counsel.webp",
    altHi: "कृष्ण अर्जुन को दिव्य मार्गदर्शन देते हुए",
    altEn: "Krishna guiding Arjuna with divine counsel",
  },
  modern: {
    src: "/comics/panel-modern.webp",
    altHi: "आज का जीवन — शांत मन से बैठा आधुनिक युवा",
    altEn: "A modern young person sitting in calm reflection",
  },
};

function Panel({
  label,
  text,
  kind,
  number,
  delay,
  bubbleRight = false,
  eager = false,
  lang,
}: {
  label: string;
  text: string;
  kind: PanelKind;
  number: number;
  delay: number;
  bubbleRight?: boolean;
  eager?: boolean;
  lang: "hi" | "en";
}) {
  const art = PANEL_IMG[kind];
  return (
    <figure className="comic-panel animate-pop m-0" style={{ animationDelay: `${delay}ms` }}>
      <div className="relative h-24 overflow-hidden sm:h-28">
        <img
          src={art.src}
          alt={lang === "hi" ? art.altHi : art.altEn}
          width={1344}
          height={768}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="block h-full w-full object-cover"
        />
        <span className="comic-halftone pointer-events-none absolute inset-0 opacity-25" />
        <span className="comic-caption absolute left-2.5 top-2.5">{label}</span>
        <span className="comic-number absolute right-2.5 top-2.5">{number}</span>
      </div>
      <div className="relative px-3 pb-3 pt-4">
        {/* tail sits outside the clip wrapper; the wrapper clips Chrome's
            new line-clamp "peek" fragment painted below the bubble box */}
        <span
          aria-hidden="true"
          className={cn("comic-tail", bubbleRight && "comic-tail-right")}
        />
        <div className="overflow-hidden">
          <p className={cn("comic-bubble text-[12px] font-medium leading-[1.55]", bubbleRight && "comic-bubble-right")}>
            {clampText(text)}
          </p>
        </div>
      </div>
    </figure>
  );
}

function StarburstBadge({ label }: { label: string }) {
  return (
    <span className="comic-starburst relative inline-flex items-center justify-center">
      <svg viewBox="0 0 80 80" className="h-14 w-14 sm:h-16 sm:w-16" aria-hidden="true">
        <path
          d="M40 4l6 10 11-5-2 12 12 2-8 9 8 9-12 2 2 12-11-5-6 10-6-10-11 5 2-12-12-2 8-9-8-9 12-2-2-12 11 5Z"
          fill="#ffb02e"
          stroke={INK}
          strokeWidth="2.4"
        />
      </svg>
      <span className="absolute inset-0 grid rotate-[-10deg] place-items-center text-center text-[9px] font-extrabold uppercase leading-tight tracking-wide text-[#26130a]">
        {label}
      </span>
    </span>
  );
}

export function ComicStrip({
  verse,
  className,
  stacked = false,
}: {
  verse: GitaVerse;
  className?: string;
  stacked?: boolean;
}) {
  const { lang, t } = useT();

  const settingText =
    (verse.context?.kind === "verse"
      ? verse.context.setting
      : verse.context?.kind === "chapter"
        ? verse.context.note_hi
        : "") || t(UI.comic.battleCaption);
  const dilemmaText =
    verse.context?.kind === "verse"
      ? verse.context.situation_hi || verse.context.arjun_state || t(UI.comic.dilemmaFallback)
      : t(UI.comic.dilemmaFallback);
  // The verse itself: Sanskrit for Hindi readers, transliteration for English UI.
  const shlokaText =
    (lang === "hi" ? verse.sanskrit : verse.translit || verse.sanskrit)
      ?.split("\n")
      .filter(Boolean)
      .slice(0, 3)
      .join(" ") || "";
  // Modern-life example: present for all 701 verses in release data.
  const modernText =
    (lang === "hi" ? verse.example_hi : verse.example_en ?? verse.example_hi) || "";
  const actionText = (lang === "hi" ? verse.action_step_hi : verse.action_step_en ?? verse.action_step_hi) || "";

  return (
    <section className={cn("relative", className)} aria-label={t(UI.comic.stripTitle)}>
      <div className="mb-2.5 flex items-center justify-end pr-1 sm:pr-2">
        <StarburstBadge label={t(UI.comic.badge)} />
      </div>
      <div className={cn("grid grid-cols-1 gap-2.5", !stacked && "grid-cols-2 lg:grid-cols-4")}>
        <Panel label={t(UI.comic.p1)} text={settingText} kind="battlefield" number={1} delay={0} eager lang={lang} />
        <Panel label={t(UI.comic.p2)} text={dilemmaText} kind="dilemma" number={2} delay={90} lang={lang} />
        <Panel label={t(UI.comic.p3)} text={shlokaText} kind="counsel" number={3} delay={180} bubbleRight lang={lang} />
        <Panel label={t(UI.comic.p4)} text={modernText} kind="modern" number={4} delay={270} bubbleRight lang={lang} />
      </div>
      {actionText && (
        <div
          className="comic-paper mt-3 flex items-start gap-2.5 rounded-xl border-2 border-[#26130a] px-4 py-3 animate-pop"
          style={{ animationDelay: "360ms", boxShadow: "3px 3px 0 rgba(38,19,10,0.85)" }}
        >
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-[#26130a] bg-[#ffb02e]">
            <Footprints className="h-3.5 w-3.5 text-[#26130a]" />
          </span>
          <p className="text-[12.5px] leading-relaxed text-[#3d2210]">
            <span className="mr-1.5 font-bold uppercase tracking-wide">{t(UI.comic.action)}:</span>
            {actionText}
          </p>
        </div>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <ScrollText className="h-3 w-3 shrink-0" />
        {t(UI.comic.credit)}
      </p>
    </section>
  );
}

const STORY_IMG: Record<string, { src: string; altHi: string; altEn: string }> = {
  mahabharata: {
    src: "/comics/story-mahabharata.webp",
    altHi: "महाभारत का युद्ध दृश्य — बाजे, ध्वज और हाथी",
    altEn: "Mahabharata war scene with conches, banners and elephants",
  },
  gita_context: {
    src: "/comics/story-gita.webp",
    altHi: "कृष्ण और अर्जुन का दिव्य संवाद",
    altEn: "Divine dialogue between Krishna and Arjuna",
  },
  modern: {
    src: "/comics/story-modern.webp",
    altHi: "आज का जीवन — कार्य और मन की शांति का संतुलन",
    altEn: "Modern life — balancing work and inner calm",
  },
};

/** Illustrated banner for story cards, keyed by story source. */
export function StoryMiniArt({ story, className }: { story: GitaStory; className?: string }) {
  const { lang } = useT();
  const art = STORY_IMG[String(story.source_type)] ?? STORY_IMG.modern;
  return (
    <figure className={cn("relative m-0 h-20 overflow-hidden border-b-2 border-[#26130a]", className)}>
      <img
        src={art.src}
        alt={lang === "hi" ? art.altHi : art.altEn}
        width={1344}
        height={768}
        loading="lazy"
        decoding="async"
        className="block h-full w-full object-cover"
      />
      <span className="comic-halftone pointer-events-none absolute inset-0 opacity-30" />
    </figure>
  );
}
