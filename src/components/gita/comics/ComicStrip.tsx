"use client";

import { useId } from "react";
import { Footprints } from "lucide-react";
import type { GitaVerse, GitaStory } from "@/lib/gita/types";
import { useT } from "@/lib/gita/strings";
import { UI } from "@/lib/gita/strings";
import { meaningText } from "@/lib/gita/verseText";
import { cn } from "@/lib/utils";

/**
 * Shloka comic strip — deterministic SVG comic panels (no AI, no external
 * images, no faces: stylised silhouettes only). Same verse → same comic.
 */

const INK = "#26130a";

function seedOf(verse: GitaVerse): number {
  const [c, v] = verse.id.split(".");
  return (Number(c || 0) * 73 + Number(v || 0) * 17) % 997;
}

function PanelArt({ kind, seed }: { kind: "battlefield" | "dilemma" | "counsel"; seed: number }) {
  const raw = useId();
  const uid = raw.replace(/[^a-zA-Z0-9]/g, "");
  const grad = `g-${uid}`;
  const sun = `sun-${uid}`;
  const halo = `halo-${uid}`;
  const dots = `dots-${uid}`;
  const sunX = 188 + (seed % 3) * 9;
  const birds = 2 + (seed % 2);

  return (
    <svg viewBox="0 0 240 128" className="block h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          {kind === "battlefield" && (
            <>
              <stop offset="0%" stopColor="#ffe9c2" />
              <stop offset="60%" stopColor="#f7c377" />
              <stop offset="100%" stopColor="#eda15c" />
            </>
          )}
          {kind === "dilemma" && (
            <>
              <stop offset="0%" stopColor="#dfe2ea" />
              <stop offset="55%" stopColor="#c9c2d4" />
              <stop offset="100%" stopColor="#dccbb0" />
            </>
          )}
          {kind === "counsel" && (
            <>
              <stop offset="0%" stopColor="#ffe3a0" />
              <stop offset="55%" stopColor="#ffc06a" />
              <stop offset="100%" stopColor="#f49a4e" />
            </>
          )}
        </linearGradient>
        <radialGradient id={sun} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#fff6d8" />
          <stop offset="55%" stopColor="#ffd98a" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={halo} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="45%" stopColor="#ffd166" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#ffd166" stopOpacity="0" />
        </radialGradient>
        <pattern id={dots} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="1.4" cy="1.4" r="1.1" fill={INK} opacity="0.14" />
        </pattern>
      </defs>

      <rect width="240" height="128" fill={`url(#${grad})`} />

      {kind === "battlefield" && (
        <g>
          <circle cx={sunX} cy="34" r="26" fill={`url(#${sun})`} opacity="0.9" />
          <g
            className="svg-view animate-spin-slow"
            style={{ transformOrigin: `${sunX}px 34px` }}
            stroke={INK}
            strokeWidth="1.6"
            opacity="0.5"
          >
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              return (
                <line
                  key={i}
                  x1={sunX + Math.cos(a) * 20}
                  y1={34 + Math.sin(a) * 20}
                  x2={sunX + Math.cos(a) * 27}
                  y2={34 + Math.sin(a) * 27}
                />
              );
            })}
          </g>
          <circle cx={sunX} cy="34" r="9" fill="#ffedbb" stroke={INK} strokeWidth="1.6" />
          <path d="M0 96c46-16 96-18 150-8 38 7 68 6 90 2v38H0Z" fill="#c88a4b" opacity="0.85" />
          <path d="M0 106c56-12 120-10 172-2 30 5 52 4 68 1v23H0Z" fill="#8a4a22" />
          <g transform="translate(64 84)" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round">
            <path d="M-30 16h60l-6-18h-48Z" />
            <circle cx="-18" cy="22" r="8" />
            <circle cx="-18" cy="22" r="2.4" fill={INK} />
            <circle cx="18" cy="22" r="8" />
            <circle cx="18" cy="22" r="2.4" fill={INK} />
            {Array.from({ length: 6 }, (_, i) => {
              const a = (i * Math.PI) / 3;
              return (
                <g key={i} strokeWidth="1.4">
                  <line x1={-18 + Math.cos(a) * 3} y1={22 + Math.sin(a) * 3} x2={-18 + Math.cos(a) * 7} y2={22 + Math.sin(a) * 7} />
                  <line x1={18 + Math.cos(a) * 3} y1={22 + Math.sin(a) * 3} x2={18 + Math.cos(a) * 7} y2={22 + Math.sin(a) * 7} />
                </g>
              );
            })}
            <path d="M-4 -2C0-10 8-14 16-12" />
            <path d="M30 6l16-5" />
          </g>
          <line x1="36" y1="100" x2="36" y2="30" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36 30l18 5.5-18 5.5Z" fill="#e25822" stroke={INK} strokeWidth="1.6" className="animate-bob" />
          <line x1="212" y1="100" x2="212" y2="38" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M212 38l14 4.5-14 4.5Z" fill="#f6e3c0" stroke={INK} strokeWidth="1.4" className="animate-bob" style={{ animationDelay: "-1.6s" }} />
          <g stroke={INK} strokeWidth="1.6" fill="none" opacity="0.75">
            {Array.from({ length: birds }, (_, i) => (
              <path key={i} d={`M${150 + i * 22} ${22 + (i % 2) * 8}c3-3 6-3 9 0`} />
            ))}
          </g>
          <g stroke={INK} strokeWidth="1.6" opacity="0.4" strokeLinecap="round">
            <line x1="8" y1="118" x2="30" y2="118" />
            <line x1="36" y1="124" x2="64" y2="124" />
            <line x1="176" y1="120" x2="204" y2="120" />
          </g>
        </g>
      )}

      {kind === "dilemma" && (
        <g>
          <g className="animate-cloud-drift" fill="#5f6274" opacity="0.8">
            <ellipse cx="52" cy="26" rx="34" ry="12" />
            <ellipse cx="96" cy="20" rx="26" ry="10" />
            <ellipse cx="190" cy="30" rx="30" ry="11" />
          </g>
          <g stroke="#7a7f94" strokeWidth="1.6" strokeLinecap="round" opacity="0.65">
            {Array.from({ length: 7 }, (_, i) => (
              <line key={i} x1={18 + i * 32} y1={34 + (i % 3) * 6} x2={10 + i * 32} y2={54 + (i % 3) * 6} />
            ))}
          </g>
          <rect width="240" height="128" fill={`url(#${dots})`} opacity="0.5" />
          <path d="M0 102c62-10 128-10 240-2v28H0Z" fill="#5a3d28" />
          <g transform="translate(120 88)" fill={INK}>
            <circle cx="0" cy="-30" r="9" />
            <path d="M-11 -16c3-5 7-8 11-8s8 3 11 8l5 22h-32Z" />
            <path d="M-13 8h26l-3 12h-20Z" opacity="0.85" />
            <path d="M12 -20c8-2 14 2 16 8-7 0-12-2-16-8Z" opacity="0.9" />
          </g>
          <g fill="none" stroke="#5f6274" strokeWidth="3" strokeLinecap="round">
            <path d="M104 52c4-6 8-8 12-9" opacity="0.8" />
            <path d="M98 40c5-7 9-9 13-10" opacity="0.55" />
          </g>
          <g fill="#6d7188">
            <circle cx="96" cy="30" r="4" />
            <circle cx="88" cy="20" r="5.4" />
          </g>
          <g stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.85">
            <path d="M56 100c-6-10-6-22 0-32" />
            <path d="M184 100c6-10 6-22 0-32" />
          </g>
        </g>
      )}

      {kind === "counsel" && (
        <g>
          <circle cx="120" cy="52" r="46" fill={`url(#${halo})`} className="animate-halo" />
          <g
            className="svg-view animate-spin-slow"
            style={{ transformOrigin: "120px 50px", animationDuration: "48s" }}
            fill="#ffcf5e"
            stroke={INK}
            strokeWidth="1.6"
            opacity="0.9"
          >
            <path d="M120 14l7 16 17-6-5 17 16 8-16 8 5 17-17-6-7 16-7-16-17 6 5-17-16-8 16-8-5-17 17 6Z" />
          </g>
          <g transform="translate(120 62)" fill={INK}>
            <circle cx="0" cy="-18" r="8.5" />
            <path d="M0 -27c7 0 11-5 8-11 7 4 9 13 3 18Z" opacity="0.85" />
            <path d="M-10 -6c3-5 6-7 10-7s7 2 10 7l4 18h-28Z" />
            <path d="M-12 12h24l-2 10h-20Z" opacity="0.8" />
          </g>
          <g transform="translate(58 92)" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round">
            <path d="M-22 10h44l-4-14h-36Z" />
            <circle cx="-13" cy="15" r="6" />
            <circle cx="13" cy="15" r="6" />
          </g>
          <g stroke={INK} strokeWidth="1.4" opacity="0.45" strokeLinecap="round">
            <line x1="20" y1="28" x2="34" y2="28" />
            <line x1="14" y1="38" x2="26" y2="38" />
            <line x1="212" y1="96" x2="226" y2="96" />
            <line x1="204" y1="106" x2="218" y2="106" />
          </g>
          <g fill="none" stroke={INK} strokeWidth="1.6" opacity="0.7">
            {Array.from({ length: 3 }, (_, i) => (
              <path key={i} d={`M${44 + i * 24} ${18 + (i % 2) * 6}c3-3 6-3 9 0`} />
            ))}
          </g>
          <rect width="240" height="128" fill={`url(#${dots})`} opacity="0.35" />
        </g>
      )}
    </svg>
  );
}

function Panel({
  label,
  text,
  kind,
  seed,
  number,
  delay,
  bubbleRight = false,
}: {
  label: string;
  text: string;
  kind: "battlefield" | "dilemma" | "counsel";
  seed: number;
  number: number;
  delay: number;
  bubbleRight?: boolean;
}) {
  return (
    <div className="comic-panel animate-pop" style={{ animationDelay: `${delay}ms` }}>
      <div className="relative h-24 overflow-hidden sm:h-28">
        <PanelArt kind={kind} seed={seed} />
        <span className="comic-caption absolute left-2.5 top-2.5">{label}</span>
        <span className="comic-number absolute right-2.5 top-2.5">{number}</span>
      </div>
      <div className="relative px-3 pb-3 pt-4">
        <p
          className={cn(
            "comic-bubble text-[12px] font-medium leading-[1.55] line-clamp-4",
            bubbleRight && "comic-bubble-right"
          )}
        >
          {text}
        </p>
      </div>
    </div>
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
  const seed = seedOf(verse);

  const settingText =
    (verse.context.kind === "verse" ? verse.context.setting : verse.context.note_hi) ||
    t(UI.comic.battleCaption);
  const dilemmaText =
    verse.context.kind === "verse"
      ? verse.context.situation_hi || verse.context.arjun_state || t(UI.comic.dilemmaFallback)
      : t(UI.comic.dilemmaFallback);
  // Release-safe verses may ship without any translation fields — fall back to
  // the transliteration, then the Sanskrit itself, so the bubble is never empty.
  const counselText =
    meaningText(verse, lang) ||
    (lang === "hi" ? verse.meaning_hi || verse.hindi : verse.meaning_en || verse.english) ||
    (lang === "en" ? verse.meaning_hi || verse.hindi : verse.meaning_en || verse.english) ||
    verse.translit?.replace(/\n/g, " ") ||
    verse.sanskrit.replace(/\n/g, "  ");
  const actionText = (lang === "hi" ? verse.action_step_hi : verse.action_step_en ?? verse.action_step_hi) || "";

  return (
    <section className={cn("relative", className)} aria-label={t(UI.comic.stripTitle)}>
      <div className="mb-2.5 flex items-center justify-end pr-1 sm:pr-2">
        <StarburstBadge label={t(UI.comic.badge)} />
      </div>
      <div className={cn("grid gap-2.5", !stacked && "sm:grid-cols-3")}>
        <Panel label={t(UI.comic.p1)} text={settingText} kind="battlefield" seed={seed} number={1} delay={0} />
        <Panel label={t(UI.comic.p2)} text={dilemmaText} kind="dilemma" seed={seed + 1} number={2} delay={110} />
        <Panel
          label={t(UI.comic.p3)}
          text={counselText}
          kind="counsel"
          seed={seed + 2}
          number={3}
          delay={220}
          bubbleRight
        />
      </div>
      {actionText && (
        <div
          className="comic-paper mt-3 flex items-start gap-2.5 rounded-xl border-2 border-[#26130a] px-4 py-3 animate-pop"
          style={{ animationDelay: "330ms", boxShadow: "3px 3px 0 rgba(38,19,10,0.85)" }}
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
    </section>
  );
}

/** Mini comic banner art for story cards, keyed by story source. */
export function StoryMiniArt({ story, className }: { story: GitaStory; className?: string }) {
  const raw = useId();
  const uid = raw.replace(/[^a-zA-Z0-9]/g, "");
  const grad = `sm-${uid}`;
  const seed = (story.id.length * 31 + story.verse_ids.length * 13) % 997;

  return (
    <div className={cn("relative h-20 overflow-hidden border-b-2 border-[#26130a]", className)} aria-hidden="true">
      <svg viewBox="0 0 240 80" className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
            {story.source_type === "mahabharata" && (
              <>
                <stop offset="0%" stopColor="#f6bd6d" />
                <stop offset="100%" stopColor="#d96f2b" />
              </>
            )}
            {story.source_type === "gita_context" && (
              <>
                <stop offset="0%" stopColor="#ffe3a0" />
                <stop offset="100%" stopColor="#f49a4e" />
              </>
            )}
            {story.source_type === "modern" && (
              <>
                <stop offset="0%" stopColor="#bfe3e0" />
                <stop offset="100%" stopColor="#7fb8b1" />
              </>
            )}
          </linearGradient>
        </defs>
        <rect width="240" height="80" fill={`url(#${grad})`} />

        {story.source_type === "mahabharata" && (
          <g>
            <circle cx={186 + (seed % 3) * 6} cy="18" r="11" fill="#ffedbb" stroke={INK} strokeWidth="1.6" />
            <path d="M0 58c52-10 110-12 160-4 34 5 60 4 80 1v25H0Z" fill="#8a4a22" />
            <g transform="translate(88 44)" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round">
              <path d="M-26 12h52l-5-15h-42Z" />
              <circle cx="-15" cy="17" r="6.5" />
              <circle cx="15" cy="17" r="6.5" />
              <path d="M28 3l14-4" />
            </g>
            <line x1="40" y1="52" x2="40" y2="24" stroke={INK} strokeWidth="1.8" />
            <path d="M40 24l12 3.5L40 31Z" fill="#e25822" stroke={INK} strokeWidth="1.2" className="animate-bob" />
            <g stroke={INK} strokeWidth="1.4" fill="none" opacity="0.7">
              <path d="M150 26c3-3 6-3 9 0" />
              <path d="M170 34c3-3 6-3 9 0" />
            </g>
          </g>
        )}

        {story.source_type === "gita_context" && (
          <g>
            <circle cx="120" cy="34" r="24" fill="#ffd166" opacity="0.6" className="animate-halo" />
            <g transform="translate(96 40)" fill={INK}>
              <circle cx="0" cy="-12" r="7" />
              <path d="M0 -19c5 0 8-4 6-8 5 3 6 9 2 12Z" opacity="0.85" />
              <path d="M-8 -3c2-4 5-5 8-5s6 1 8 5l3 12h-22Z" />
            </g>
            <g transform="translate(148 40)" fill={INK}>
              <circle cx="0" cy="-11" r="6.5" />
              <path d="M-8 -2c2-4 5-5 8-5s6 1 8 5l3 11h-22Z" />
              <path d="M9 -8c7 1 11 6 10 13" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
            </g>
            <g stroke={INK} strokeWidth="1.4" opacity="0.5" strokeLinecap="round">
              <line x1="16" y1="20" x2="30" y2="20" />
              <line x1="210" y1="22" x2="224" y2="22" />
            </g>
            <path d="M0 62c62-8 128-8 240-1v19H0Z" fill="#c88a4b" />
          </g>
        )}

        {story.source_type === "modern" && (
          <g>
            <g fill={INK} opacity="0.85">
              <rect x="14" y="34" width="20" height="34" />
              <rect x="40" y="22" width="16" height="46" />
              <rect x="62" y="40" width="22" height="28" />
              <rect x="196" y="30" width="18" height="38" />
              <rect x="220" y="42" width="16" height="26" />
            </g>
            <g fill="#ffedbb" opacity="0.9">
              <rect x="18" y="40" width="4" height="5" />
              <rect x="26" y="50" width="4" height="5" />
              <rect x="45" y="28" width="4" height="5" />
              <rect x="46" y="44" width="4" height="5" />
              <rect x="68" y="46" width="4" height="5" />
              <rect x="201" y="36" width="4" height="5" />
              <rect x="225" y="48" width="4" height="5" />
            </g>
            <g transform="translate(130 54)" fill={INK}>
              <circle cx="0" cy="-14" r="7" />
              <path d="M-9 0c2-5 5-7 9-7s7 2 9 7l3 12h-24Z" />
              <rect x="10" y="-6" width="9" height="14" rx="2" fill="#ffd166" stroke={INK} strokeWidth="1.6" />
            </g>
            <g fill="none" stroke="#e25822" strokeWidth="2" opacity="0.75">
              <path d="M118 26c3-4 7-4 10 0" />
            </g>
          </g>
        )}
      </svg>
      <span className="comic-halftone pointer-events-none absolute inset-0 opacity-40" />
    </div>
  );
}
