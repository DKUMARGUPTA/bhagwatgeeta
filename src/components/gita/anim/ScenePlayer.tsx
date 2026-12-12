"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  CaptionsOff,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useContent } from "../ContentProvider";
import { Asset, paletteOf } from "./StageArt";
import { composeScene } from "@/lib/gita/anim/composer";
import { validateScene } from "@/lib/gita/anim/validator";
import { SCENE_EASINGS, type SceneBeat, type SceneSpec } from "@/lib/gita/anim/types";
import type { GitaVerse } from "@/lib/gita/types";
import { cancelSpeech, isSpeechSupported, speak } from "@/lib/gita/tts";
import { narrationText } from "@/lib/gita/verseText";
import { useGitaStore } from "@/lib/gita/store";
import { verseRef } from "@/lib/gita/text";
import { UI, useT } from "@/lib/gita/strings";
import { cn } from "@/lib/utils";

export function ScenePlayerById({
  verseId,
  embedded = false,
  className,
}: {
  verseId: string;
  embedded?: boolean;
  className?: string;
}) {
  const { verses } = useContent();
  const verse = verses.find((v) => v.id === verseId) ?? null;
  if (!verse) return null;
  return <ScenePlayer verse={verse} embedded={embedded} className={className} />;
}


const CHAIN_LABELS = ["चिंतन", "आसक्ति", "कामना", "क्रोध", "मोह", "स्मृति-भ्रम", "पतन"];

/**
 * Illustrated backdrops per scene mood (bundled comic art — no runtime AI).
 * The SVG stage assets still animate on top of the artwork.
 */
const SCENE_ART: Record<string, string> = {
  action: "/comics/panel-battlefield.webp",
  time: "/comics/panel-battlefield.webp",
  anger: "/comics/panel-dilemma.webp",
  restlessness: "/comics/panel-dilemma.webp",
  wisdom: "/comics/panel-counsel.webp",
  transformation: "/comics/panel-counsel.webp",
  awakening: "/comics/panel-counsel.webp",
  expansion: "/comics/panel-counsel.webp",
  calm: "/comics/panel-modern.webp",
  hope: "/comics/panel-modern.webp",
  purification: "/comics/panel-modern.webp",
};

function artForMood(mood: string): string {
  return SCENE_ART[mood] ?? "/comics/panel-counsel.webp";
}

const SVG_NS = "http://www.w3.org/2000/svg";

function targetOf(root: HTMLElement | null, id: string): HTMLElement | SVGElement | null {
  if (!root || !id) return null;
  return root.querySelector<HTMLElement | SVGElement>(`[data-anim="${CSS.escape(id)}"]`);
}

function resetHidden(root: HTMLElement | null) {
  if (!root) return;
  root.querySelectorAll<HTMLElement>("[data-anim]").forEach((el) => {
    el.getAnimations().forEach((a) => a.cancel());
    el.style.opacity = "0";
  });
}

export function ScenePlayer({
  verse,
  embedded = false,
  className,
}: {
  verse: GitaVerse;
  embedded?: boolean;
  className?: string;
}) {
  const { aux } = useContent();
  const { lang, t } = useT();
  const ttsRate = useGitaStore((s) => s.ttsRate);

  const scene: SceneSpec | null = useMemo(() => {
    if (!aux) return null;
    const raw = verse.scene ?? composeScene(verse, aux.motifs);
    const result = validateScene(raw);
    const valid =
      result.scene ?? validateScene(composeScene(verse, aux.motifs)).scene;
    if (!valid) return null;

    // Hand-authored scenes may omit captions; always guarantee a meaning caption.
    if (!valid.beats.some((b) => b.text)) {
      const beats = [...valid.beats];
      let t = Math.max(...beats.map((b) => b.at + (b.duration ?? 0.8)));
      const count = verse.sanskrit.split("\n").filter(Boolean).length;
      for (let i = 0; i < count; i++) {
        if (!beats.some((b) => b.target === `line-${i}`)) {
          beats.push({ at: t, do: "reveal", target: `line-${i}`, duration: 0.9, ease: "ease-out" });
        }
        t += 1.5;
      }
      beats.push({ at: t, do: "reveal", text: verse.hindi || verse.meaning_hi, duration: 1.2, ease: "ease-out" });
      beats.push({
        at: t + 1.8,
        do: "reveal",
        text: lang === "hi" ? verse.action_step_hi : verse.action_step_en ?? verse.action_step_hi,
        duration: 1.2,
        ease: "ease-out",
      });
      return { ...valid, beats: beats.sort((a, b) => a.at - b.at) };
    }
    return valid;
  }, [verse, aux, lang]);

  const palette = paletteOf(scene?.mood ?? "wisdom", aux?.motifs.palettes ?? {});
  const celestial = ["fear", "time", "calm"].includes(scene?.mood ?? "") ? "moon" : "sun";

  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState(true);
  const [narrate, setNarrate] = useState(false);
  const [caption, setCaption] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<SVGSVGElement>(null);
  const stageInnerRef = useRef<SVGGElement>(null);
  const particlesRef = useRef<SVGGElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef({ startedAt: 0, offset: 0, playing: false });
  const rafRef = useRef<number | null>(null);
  const animsRef = useRef<Animation[]>([]);
  const firedRef = useRef<Set<SceneBeat>>(new Set());
  const speedRef = useRef(1);
  const reducedRef = useRef(false);
  const tickRef = useRef<() => void>(() => {});

  const total = useMemo(() => {
    if (!scene) return 10;
    return Math.max(...scene.beats.map((b) => b.at + (b.duration ?? 0.8))) + 0.8;
  }, [scene]);

  const lines = useMemo(() => verse.sanskrit.split("\n").filter(Boolean), [verse.sanskrit]);

  useEffect(() => {
    reducedRef.current =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    speedRef.current = speed;
    for (const anim of animsRef.current) {
      try {
        anim.updatePlaybackRate?.(speed);
      } catch {
        /* older browsers */
      }
    }
  }, [speed]);

  const resetAll = useCallback(() => {
    animsRef.current.forEach((a) => a.cancel());
    animsRef.current = [];
    firedRef.current.clear();
    if (particlesRef.current) particlesRef.current.replaceChildren();
    resetHidden(rootRef.current);
    setCaption(null);
    if (progressRef.current) progressRef.current.style.width = "0%";
  }, []);

  const finishAll = useCallback(() => {
    if (!scene) return;
    animsRef.current.forEach((a) => a.cancel());
    animsRef.current = [];
    rootRef.current?.querySelectorAll<HTMLElement>("[data-anim]").forEach((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      el.style.opacity = "1";
    });
    const lastCaption = [...scene.beats].reverse().find((b) => b.text);
    setCaption(lastCaption?.text ?? (verse.hindi || verse.meaning_hi || null));
    if (progressRef.current) progressRef.current.style.width = "100%";
    setFinished(true);
    setPlaying(false);
  }, [scene, verse.hindi, verse.meaning_hi]);

  const fireBeat = useCallback(
    (beat: SceneBeat) => {
      const speed = speedRef.current;
      const dur = ((beat.duration ?? 0.8) * 1000) / speed;
      const easing = SCENE_EASINGS[beat.ease ?? "ease"] ?? "ease";

      if (beat.do === "particles") {
        const group = particlesRef.current;
        if (!group) return;
        const count = Math.min(Math.max(Math.round(beat.value ?? 18), 4), 40);
        for (let i = 0; i < count; i++) {
          const dot = document.createElementNS(SVG_NS, "circle");
          dot.setAttribute("cx", String(24 + Math.random() * 312));
          dot.setAttribute("cy", String(60 + Math.random() * 120));
          dot.setAttribute("r", String(1 + Math.random() * 2));
          dot.setAttribute("fill", "var(--gold)");
          dot.style.transformBox = "fill-box";
          dot.style.transformOrigin = "center";
          dot.style.opacity = "0";
          group.appendChild(dot);
          const anim = dot.animate(
            [
              { opacity: 0, transform: "translateY(8px)" },
              { opacity: 0.85, transform: "translateY(-16px)" },
              { opacity: 0, transform: "translateY(-34px)" },
            ],
            { duration: (1600 + Math.random() * 1600) / speed, easing: "ease-out", fill: "forwards" }
          );
          animsRef.current.push(anim);
          anim.onfinish = () => dot.remove();
        }
        return;
      }

      if (beat.do === "reveal" && beat.text != null) {
        setCaption(beat.text);
        return;
      }

      const el = targetOf(rootRef.current, beat.target ?? "");
      if (!el) return;
      el.style.transformBox = "fill-box";
      el.style.transformOrigin = "center";

      const push = (anim: Animation) => {
        animsRef.current.push(anim);
      };
      const base = { duration: dur, easing, fill: "forwards" as const };

      switch (beat.do) {
        case "fadeIn":
          push(el.animate([{ opacity: 0 }, { opacity: 1 }], base));
          break;
        case "fadeOut":
          push(el.animate([{ opacity: 1 }, { opacity: 0 }], base));
          break;
        case "reveal":
          push(
            el.animate(
              [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0px)" }],
              base
            )
          );
          break;
        case "scale":
          push(
            el.animate([{ transform: "scale(1)" }, { transform: `scale(${beat.value ?? 1.2})` }], base)
          );
          break;
        case "glow":
          push(
            el.animate(
              [{ filter: "brightness(1)" }, { filter: `brightness(${beat.value ?? 1.4})` }, { filter: "brightness(1.18)" }],
              base
            )
          );
          break;
        case "highlight":
          push(
            el.animate(
              [{ filter: "brightness(1)" }, { filter: "brightness(1.7)" }, { filter: "brightness(1)" }],
              { duration: dur, easing }
            )
          );
          break;
        case "pulse": {
          const iterations = Math.max(1, Math.round(beat.value ?? 3));
          push(
            el.animate(
              [{ filter: "brightness(1)" }, { filter: "brightness(1.5)" }, { filter: "brightness(1)" }],
              { duration: dur, easing: "ease-in-out", iterations }
            )
          );
          break;
        }
        case "move": {
          const fromX = beat.from === "off-left" ? -70 : beat.from === "off-right" ? 70 : 0;
          push(
            el.animate(
              [{ opacity: 0, transform: `translateX(${fromX}px)` }, { opacity: 1, transform: "translateX(0px)" }],
              base
            )
          );
          break;
        }
        case "morph": {
          const from = beat.from ? targetOf(rootRef.current, beat.from) : null;
          if (from) push(from.animate([{ opacity: 1 }, { opacity: 0 }], base));
          push(
            el.animate(
              [{ opacity: 0, transform: "scale(0.7)" }, { opacity: 1, transform: "scale(1)" }],
              base
            )
          );
          break;
        }
        case "camera.pan": {
          const pan = stageInnerRef.current?.animate(
            [{ transform: "translateX(0px)" }, { transform: `translateX(${(beat.value ?? 0.1) * -70}px)` }],
            base
          );
          if (pan) push(pan);
          break;
        }
        case "camera.zoom": {
          const zoom = stageInnerRef.current?.animate(
            [{ transform: "scale(1)" }, { transform: `scale(${beat.value ?? 1.05})` }],
            base
          );
          if (zoom) push(zoom);
          break;
        }
        default:
          break;
      }
    },
    []
  );

  const stopClock = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    const clock = clockRef.current;
    const t = clock.offset + (performance.now() - clock.startedAt) / 1000;
    if (progressRef.current && scene) {
      progressRef.current.style.width = `${Math.min(100, (t / total) * 100)}%`;
    }
    if (scene) {
      for (const beat of scene.beats) {
        if (!firedRef.current.has(beat) && t >= beat.at) {
          firedRef.current.add(beat);
          fireBeat(beat);
        }
      }
    }
    if (t >= total) {
      clock.playing = false;
      clock.offset = total;
      stopClock();
      setPlaying(false);
      setFinished(true);
      return;
    }
    rafRef.current = requestAnimationFrame(() => tickRef.current());
  }, [fireBeat, scene, stopClock, total]);

  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const play = useCallback(() => {
    if (!scene) return;
    cancelSpeech();
    if (reducedRef.current) {
      finishAll();
      return;
    }
    if (finished || clockRef.current.offset >= total) {
      resetAll();
      clockRef.current.offset = 0;
      setFinished(false);
    }
    clockRef.current.startedAt = performance.now();
    clockRef.current.playing = true;
    setPlaying(true);
    for (const anim of animsRef.current) {
      try {
        anim.play();
      } catch {
        /* noop */
      }
    }
    if (narrate && isSpeechSupported()) {
      void speak(`${verse.sanskrit}। ${narrationText(verse, "hi") || verse.hindi || verse.meaning_hi || ""}`, "hi", { rate: Math.min(1.2, ttsRate * speed) });
    }
    stopClock();
    rafRef.current = requestAnimationFrame(() => tickRef.current());
  }, [finishAll, finished, narrate, resetAll, scene, speed, stopClock, tick, total, ttsRate, verse]);

  const pause = useCallback(() => {
    const clock = clockRef.current;
    if (!clock.playing) return;
    clock.offset = clock.offset + (performance.now() - clock.startedAt) / 1000;
    clock.playing = false;
    stopClock();
    setPlaying(false);
    for (const anim of animsRef.current) {
      try {
        anim.pause();
      } catch {
        /* noop */
      }
    }
    cancelSpeech();
  }, [stopClock]);

  const toggle = useCallback(() => {
    if (clockRef.current.playing) pause();
    else play();
  }, [pause, play]);

  const replay = useCallback(() => {
    resetAll();
    clockRef.current.offset = 0;
    setFinished(false);
    const clock = clockRef.current;
    clock.startedAt = performance.now();
    clock.playing = true;
    setPlaying(true);
    if (narrate && isSpeechSupported()) {
      void speak(`${verse.sanskrit}। ${narrationText(verse, "hi") || verse.hindi || verse.meaning_hi || ""}`, "hi", { rate: Math.min(1.2, ttsRate * speed) });
    }
    stopClock();
    rafRef.current = requestAnimationFrame(() => tickRef.current());
  }, [narrate, resetAll, speed, stopClock, tick, ttsRate, verse]);

  useEffect(() => {
    // auto-play on mount / verse change
    const id = window.setTimeout(() => play(), 220);
    return () => {
      window.clearTimeout(id);
      stopClock();
      cancelSpeech();
      animsRef.current.forEach((a) => a.cancel());
      animsRef.current = [];
    };
  }, [verse.id]);

  useEffect(() => {
    return () => cancelSpeech();
  }, []);

  const shareImage = useCallback(async () => {
    const svg = stageRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", "720");
    clone.setAttribute("height", "440");
    clone.style.setProperty("--gold", "#e8b64c");
    clone.querySelectorAll("[data-transient]").forEach((n) => n.remove());
    const xml = new XMLSerializer().serializeToString(clone);
    const image = new Image();
    await new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.onerror = () => resolve();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 520;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, 720, 520);
    const art = new Image();
    await new Promise<void>((resolve) => {
      art.onload = () => resolve();
      art.onerror = () => resolve();
      art.src = artForMood(scene?.mood ?? "wisdom");
    });
    if (art.naturalWidth > 0) {
      const ar = art.naturalWidth / art.naturalHeight;
      const boxAr = 720 / 440;
      let dw = 720;
      let dh = 440;
      if (ar > boxAr) dw = 440 * ar;
      else dh = 720 / ar;
      ctx.drawImage(art, (720 - dw) / 2, (440 - dh) / 2, dw, dh);
    }
    ctx.drawImage(image, 0, 0, 720, 440);
    ctx.fillStyle = "#fff8e7";
    ctx.font = "600 24px system-ui, sans-serif";
    ctx.fillText(verseRef(verse, lang), 26, 480);
    ctx.fillStyle = "rgba(255,248,231,0.85)";
    ctx.font = "17px system-ui, sans-serif";
    const meaning = (lang === "en" ? verse.english || verse.meaning_en : verse.hindi || verse.meaning_hi) ?? "";
    ctx.fillText(meaning.slice(0, 58), 26, 504);
    try {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `gita-sarathi-${verse.id}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      /* canvas tainted — ignore */
    }
  }, [lang, palette.bg, scene, verse]);

  if (!scene) {
    return (
      <div className={cn("rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground", className)}>
        {t(UI.common.loading)}
      </div>
    );
  }

  const ink = palette.fg;

  return (
    <div ref={rootRef} className={cn("flex flex-col gap-3", className)}>
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border border-border"
        style={{ background: palette.bg }}
      >
        <img
          src={artForMood(scene?.mood ?? "wisdom")}
          alt=""
          aria-hidden="true"
          width={1344}
          height={768}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: `linear-gradient(to top, ${palette.bg}e6 0%, ${palette.bg}66 46%, ${palette.bg}22 100%)` }}
        />
        <svg
          ref={stageRef}
          viewBox="0 0 360 220"
          className={cn("block w-full", embedded ? "h-44 sm:h-52" : "h-56 sm:h-72")}
          preserveAspectRatio="xMidYMid slice"
          role="img"
          aria-label={`Scene for ${verseRef(verse, lang)}`}
        >
          <defs>
            <linearGradient id={`sky-${verse.id.replace(".", "-")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.bg} stopOpacity="0.30" />
              <stop offset="72%" stopColor={palette.accent} stopOpacity="0.16" />
              <stop offset="100%" stopColor={palette.accent} stopOpacity="0.26" />
            </linearGradient>
            <radialGradient id={`halo-${verse.id.replace(".", "-")}`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.55" />
              <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g ref={stageInnerRef} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
            <g data-anim="sky" data-hidden="false">
              <rect x="-40" y="-40" width="440" height="300" fill={`url(#sky-${verse.id.replace(".", "-")})`} />
            </g>

            <g data-anim={celestial} data-hidden="false" transform="translate(288 54)">
              <circle r="46" fill={`url(#halo-${verse.id.replace(".", "-")})`} />
              <Asset kind={celestial} ink={ink} />
            </g>

            {scene.template === "contrast" && (
              <>
                <g data-anim="dark-half" data-hidden="true">
                  <rect x="-10" y="-20" width="190" height="260" fill="rgba(0,0,0,0.42)" />
                </g>
                <g data-anim="light-half" data-hidden="true">
                  <rect x="180" y="-20" width="190" height="260" fill="rgba(255,225,150,0.16)" />
                  <line x1="180" y1="-20" x2="180" y2="240" stroke={palette.accent} strokeWidth="1.4" opacity="0.6" />
                </g>
              </>
            )}

            {scene.template === "expansion" && (
              <g data-anim="cosmos" data-hidden="true" transform="translate(180 110)">
                <Asset kind="cosmos" ink={ink} />
              </g>
            )}

            <g data-anim="ground" data-hidden="false">
              <path d="M-10 196c60-18 120-24 190-10 62 12 122 6 190-8v60H-10Z" fill={palette.bg} opacity="0.55" />
              <path d="M-10 208c70-14 130-10 190 0 60 10 120 4 190-6v36H-10Z" fill="#000" opacity="0.18" />
            </g>

            {scene.template === "expansion" && (
              <g data-anim="silhouette" data-hidden="true" transform="translate(180 122) scale(1)">
                <Asset kind="silhouette" ink={ink} />
              </g>
            )}

            {scene.template === "dialogue" && (
              <>
                <g data-anim="chariot" data-hidden="true" transform="translate(112 152) scale(0.66)">
                  <Asset kind="chariot" ink={ink} />
                </g>
                <g data-anim="horses" data-hidden="true" transform="translate(206 158) scale(0.5)">
                  <Asset kind="horse" ink={ink} />
                  <g transform="translate(34 -4)">
                    <Asset kind="horse" ink={ink} />
                  </g>
                </g>
                <g data-anim="arjuna" data-hidden="true" transform="translate(64 128) scale(0.42)">
                  <Asset kind="arjuna" ink={ink} />
                </g>
                <g data-anim="krishna" data-hidden="true" transform="translate(116 124) scale(0.42)">
                  <Asset kind="krishna" ink={ink} />
                </g>
              </>
            )}

            {scene.template === "transformation" && (
              <>
                <g data-anim="deha" data-hidden="true" transform="translate(180 120) scale(0.9)">
                  <Asset kind="deha" ink={ink} />
                </g>
                <g data-anim="atma-orb" data-hidden="true" transform="translate(180 104) scale(0.75)">
                  <Asset kind="light-orb" ink={ink} />
                </g>
              </>
            )}

            {scene.template === "cycle" && (
              <g data-anim="wheel" data-hidden="true" transform="translate(180 112) scale(0.85)">
                <Asset kind="wheel" ink={ink} />
              </g>
            )}

            {scene.template === "cause-effect" && (
              <g data-anim="chain" data-hidden="true">
                <line
                  x1="36"
                  y1="112"
                  x2="324"
                  y2="112"
                  stroke={ink}
                  strokeWidth="1.6"
                  opacity="0.4"
                  strokeDasharray="4 4"
                />
                {CHAIN_LABELS.map((label, i) => {
                  const x = 45 + i * 45;
                  return (
                    <g key={label} data-anim={`chain-n${i + 1}`} data-hidden="true" transform={`translate(${x} 112)`}>
                      <circle r="9" fill={palette.accent} opacity="0.9" />
                      <circle r="15" fill="none" stroke={palette.accent} strokeWidth="1.2" opacity="0.45" />
                      <text
                        y="34"
                        textAnchor="middle"
                        fontSize="9"
                        fill={ink}
                        opacity="0.85"
                        style={{ fontFamily: "inherit" }}
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {(scene.props ?? []).map((asset, i) => (
              <g
                key={`${asset}-${i}`}
                data-anim={`motif-${i}`}
                data-hidden="true"
                transform={i === 0 ? "translate(180 108) scale(0.85)" : i === 1 ? "translate(90 74) scale(0.5)" : "translate(270 80) scale(0.5)"}
              >
                <Asset kind={asset} ink={ink} />
              </g>
            ))}

            <g ref={particlesRef} data-transient="true" />
          </g>
        </svg>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10">
          <div ref={progressRef} className="h-full bg-[var(--gold)]" style={{ width: "0%" }} />
        </div>
      </div>

      {/* Sanskrit lines revealed by the timeline */}
      <div className={cn("shloka-text px-1", embedded ? "text-[1.02rem]" : "text-[1.15rem]")}>
        {lines.map((line, i) => (
          <p key={i} data-anim={`line-${i}`} data-hidden="true" className="text-foreground/90">
            {line}
          </p>
        ))}
      </div>

      {captions && (caption || playing) && (
        <div className="min-h-[52px] rounded-xl border border-dashed border-saffron/40 bg-saffron/[0.07] px-3.5 py-2.5">
          <p className="text-[12.5px] leading-6 text-foreground/90">
            {caption ?? (playing ? "…" : verse.hindi || verse.meaning_hi)}
          </p>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-full px-3 text-xs"
          onClick={toggle}
          aria-label={playing ? t(UI.common.stop) : t(UI.common.listen)}
        >
          {playing ? <Pause className="mr-1.5 h-3.5 w-3.5" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
          {playing ? t(UI.common.stop) : finished ? "Replay" : "Play"}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full"
          onClick={replay}
          aria-label="Replay"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>

        <div className="ml-1 flex items-center gap-1 rounded-full border border-border bg-card p-0.5">
          {[0.75, 1, 1.5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                speed === s ? "bg-saffron/15 text-saffron" : "text-muted-foreground hover:text-foreground"
              )}
              aria-pressed={speed === s}
            >
              {s}x
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full"
          onClick={() => setCaptions((v) => !v)}
          aria-label="Captions"
          aria-pressed={captions}
        >
          {captions ? <Captions className="h-3.5 w-3.5" /> : <CaptionsOff className="h-3.5 w-3.5" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full"
          onClick={() => {
            setNarrate((v) => {
              if (v) cancelSpeech();
              return !v;
            });
          }}
          aria-label="Narration"
          aria-pressed={narrate}
        >
          {narrate ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto h-9 w-9 rounded-full"
          onClick={() => void shareImage()}
          aria-label={t(UI.common.share)}
        >
          <Download className="h-3.5 w-3.5" />
        </Button>
      </div>

      {!embedded && (
        <p className="text-[10px] leading-4 text-muted-foreground">
          {lang === "hi"
            ? `दृश्य टेम्पलेट: ${scene.template} · मूड: ${scene.mood} · पूरी तरह डिवाइस पर बनता है — कोई AI नहीं।`
            : `Template: ${scene.template} · Mood: ${scene.mood} · Composed fully on-device — no AI.`}
        </p>
      )}
    </div>
  );
}
