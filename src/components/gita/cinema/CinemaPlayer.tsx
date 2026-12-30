"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Languages,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  formatDuration,
  sceneAudio,
  sceneCaptions,
  sceneDuration,
  storyDuration,
  type CinemaStory,
} from "@/lib/gita/cinema";
import { useGitaStore, type Lang } from "@/lib/gita/store";
import { verseRef } from "@/lib/gita/text";
import { cn } from "@/lib/utils";

const KEN: Record<string, string> = {
  in: "ken-in",
  out: "ken-out",
  left: "ken-left",
  right: "ken-right",
};

function findCaptionIndex(caps: { t: number; text: string }[], t: number): number {
  let lo = 0;
  let hi = caps.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (caps[mid].t <= t) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

export function CinemaPlayer({
  story,
  stories,
  onOpenVerse,
  onSelectStory,
  onClose,
}: {
  story: CinemaStory;
  stories: CinemaStory[];
  onOpenVerse: (id: string) => void;
  onSelectStory: (story: CinemaStory) => void;
  onClose: () => void;
}) {
  const appLang = useGitaStore((s) => s.lang);
  const [lang, setLang] = useState<Lang>(appLang);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [caption, setCaption] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [reduced, setReduced] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const captionIdxRef = useRef(-1);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scenes = story.scenes;
  const scene = scenes[sceneIdx];
  const nextStory = useMemo(() => {
    const i = stories.findIndex((s) => s.id === story.id);
    return stories[(i + 1) % stories.length] ?? null;
  }, [stories, story.id]);
  const totalDur = useMemo(() => storyDuration(story, lang), [story, lang]);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 2800);
  }, []);

  // ---------- audio engine ----------
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = "";
      audioRef.current = null;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // scene / language change -> load audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    captionIdxRef.current = -1;
    setCaption(null);
    setProgress(0);
    audio.src = sceneAudio(scene, lang);
    audio.muted = muted;
    audio.currentTime = 0;
    // preload next scene audio + image
    const next = scenes[sceneIdx + 1];
    if (next) {
      const pre = new Audio();
      pre.preload = "auto";
      pre.src = sceneAudio(next, lang);
      const img = new Image();
      img.src = next.image;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneIdx, lang, story.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.muted = muted;
  }, [muted]);

  // ended -> advance
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (sceneIdx < scenes.length - 1) {
        setSceneIdx((i) => i + 1);
      } else {
        setPlaying(false);
        setEnded(true);
        setControlsVisible(true);
      }
    };
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [sceneIdx, scenes.length]);

  // progress + captions loop
  useEffect(() => {
    const tick = () => {
      const audio = audioRef.current;
      if (audio && scene) {
        const dur = audio.duration || sceneDuration(scene, lang);
        const t = audio.currentTime;
        setProgress(Math.min(1, t / (dur || 1)));
        const caps = sceneCaptions(scene, lang);
        const idx = findCaptionIndex(caps, t);
        if (idx !== captionIdxRef.current) {
          captionIdxRef.current = idx;
          setCaption(idx >= 0 ? caps[idx].text : null);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [scene, lang]);

  // play/pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing && !ended) {
      audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }, [playing, ended]);

  // reduced motion
  useEffect(() => {
    setReduced(
      typeof window !== "undefined" &&
        Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    );
  }, []);

  const goto = useCallback(
    (idx: number) => {
      if (idx < 0) {
        const i = stories.findIndex((s) => s.id === story.id);
        onSelectStory(stories[(i - 1 + stories.length) % stories.length]);
        return;
      }
      if (idx >= scenes.length) {
        setEnded(true);
        setPlaying(false);
        setControlsVisible(true);
        return;
      }
      setEnded(false);
      setSceneIdx(idx);
      setPlaying(true);
      bumpControls();
    },
    [scenes.length, stories, story.id, onSelectStory, bumpControls]
  );

  const replay = useCallback(() => {
    setSceneIdx(0);
    setEnded(false);
    setPlaying(true);
    bumpControls();
  }, [bumpControls]);

  // esc close, space play, arrows navigate, visibility pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
        bumpControls();
      }
      if (e.key === "ArrowRight") goto(sceneIdx + 1);
      if (e.key === "ArrowLeft") goto(sceneIdx - 1);
    };
    const onVis = () => {
      if (document.hidden) setPlaying(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [sceneIdx, onClose, goto, bumpControls]);

  const onSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.3) {
      goto(sceneIdx - 1);
    } else if (x > rect.width * 0.7) {
      goto(sceneIdx + 1);
    } else {
      if (ended) {
        setControlsVisible(true);
        if (hideTimer.current) clearTimeout(hideTimer.current);
        return;
      }
      setPlaying((p) => !p);
      bumpControls();
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goto(sceneIdx + 1);
      else goto(sceneIdx - 1);
    }
    touchRef.current = null;
  };

  const kenStyle: React.CSSProperties | undefined =
    !reduced && !ended
      ? {
          animationName: KEN[scene.ken] ?? KEN.in,
          animationDuration: `${sceneDuration(scene, lang) + 1.4}s`,
          animationTimingFunction: "ease-out",
          animationFillMode: "forwards",
        }
      : undefined;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={lang === "hi" ? story.title_hi : story.title_en}
    >
      {/* 9:16 stage */}
      <div className="relative h-full w-full max-w-[520px] overflow-hidden bg-black sm:h-[min(100dvh,900px)] sm:rounded-3xl">
        {/* scene image */}
        <div
          className="absolute inset-0 cursor-pointer select-none"
          onClick={onSurfaceTap}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <img
            key={`${story.id}-${sceneIdx}`}
            src={scene.image}
            alt=""
            draggable={false}
            className="h-full w-full object-cover"
            style={kenStyle}
          />
          {/* cinematic gradients */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 via-black/25 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        </div>

        {/* TOP: progress segments + title + close */}
        <div
          className={cn(
            "absolute inset-x-0 top-0 z-20 flex flex-col gap-2 px-4 pt-4 transition-all duration-300",
            controlsVisible ? "opacity-100" : "opacity-70"
          )}
        >
          <div className="flex gap-1.5">
            {scenes.map((_, i) => (
              <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-gold transition-[width] duration-150 ease-linear"
                  style={{
                    width: i < sceneIdx || (i === sceneIdx && ended) ? "100%" : i === sceneIdx ? `${progress * 100}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>
          <div
            className={cn(
              "flex items-center justify-between gap-2 transition-opacity duration-300",
              controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white/95">
                {lang === "hi" ? story.title_hi : story.title_en}
              </p>
              <p className="truncate text-[11px] text-white/60">
                {lang === "hi" ? story.tagline_hi : story.tagline_en}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === "hi" ? "en" : "hi")}
              className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur transition-colors hover:bg-white/20"
              aria-label={lang === "hi" ? "Switch to English" : "हिन्दी में बदलें"}
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === "hi" ? "EN" : "हि"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-white/90 backdrop-blur transition-colors hover:bg-white/20"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* BOTTOM: caption + controls / end card */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-4 px-5 pb-6 pt-2">
          {!ended && caption && (
            <p
              key={caption}
              className="animate-caption mx-auto max-w-[94%] text-center text-[15px] font-semibold leading-relaxed text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-base"
              aria-live="polite"
            >
              {caption}
            </p>
          )}

          {ended ? (
            <EndCard
              story={story}
              lang={lang}
              totalDur={totalDur}
              nextStory={nextStory}
              onOpenVerse={onOpenVerse}
              onReplay={replay}
              onNextStory={() => nextStory && nextStory.id !== story.id && onSelectStory(nextStory)}
            />
          ) : (
            <div
              className={cn(
                "flex items-center gap-3 transition-all duration-300",
                controlsVisible ? "opacity-100" : "translate-y-3 opacity-0"
              )}
            >
              <button
                type="button"
                onClick={() => goto(sceneIdx - 1)}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white/90 backdrop-blur transition-colors hover:bg-white/20"
                aria-label={lang === "hi" ? "पिछला दृश्य" : "Previous scene"}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying((p) => !p);
                  bumpControls();
                }}
                className="grid h-13 w-13 place-items-center rounded-full bg-gold text-[#3d100c] shadow-lg shadow-black/40 transition-transform active:scale-95"
                aria-label={playing ? (lang === "hi" ? "रोकें" : "Pause") : lang === "hi" ? "चलाएँ" : "Play"}
              >
                {playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => goto(sceneIdx + 1)}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white/90 backdrop-blur transition-colors hover:bg-white/20"
                aria-label={lang === "hi" ? "अगला दृश्य" : "Next scene"}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white/90 backdrop-blur transition-colors hover:bg-white/20"
                aria-label={muted ? (lang === "hi" ? "आवाज़ चालू करें" : "Unmute") : lang === "hi" ? "मौन" : "Mute"}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EndCard({
  story,
  lang,
  totalDur,
  nextStory,
  onOpenVerse,
  onReplay,
  onNextStory,
}: {
  story: CinemaStory;
  lang: Lang;
  totalDur: number;
  nextStory: CinemaStory | null;
  onOpenVerse: (id: string) => void;
  onReplay: () => void;
  onNextStory: () => void;
}) {
  return (
    <div className="animate-caption w-full max-w-sm rounded-2xl border border-white/15 bg-black/45 p-5 text-center backdrop-blur-xl">
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
        {lang === "hi" ? "कथा समाप्त" : "The End"}
      </p>
      <h3 className="mt-2 text-lg font-bold text-white">
        {lang === "hi" ? story.title_hi : story.title_en}
      </h3>
      <p className="mt-1 text-xs text-white/60">
        {lang === "hi" ? story.tagline_hi : story.tagline_en} · {formatDuration(totalDur)} min
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {story.verse_ids.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onOpenVerse(id)}
            className="rounded-full bg-gold px-4 py-2 text-xs font-bold text-[#3d100c] shadow-lg transition-transform active:scale-95"
          >
            {lang === "hi" ? "श्लोक पढ़ें · " : "Read verse · "}
            {verseRef({ chapter: Number(id.split(".")[0]), verse: Number(id.split(".")[1]) }, lang)}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onReplay}
          className="flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white/90 transition-colors hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {lang === "hi" ? "फिर से देखें" : "Replay"}
        </button>
        {nextStory && nextStory.id !== story.id && (
          <button
            type="button"
            onClick={onNextStory}
            className="flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white/90 transition-colors hover:bg-white/10"
          >
            {lang === "hi" ? `अगली कथा: ${nextStory.title_hi}` : `Next: ${nextStory.title_en}`}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
