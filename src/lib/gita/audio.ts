/**
 * Gita Sarathi — recorded audio playback (Web Audio <audio> element).
 *
 * Three audio kinds live in public/audio/<kind>/<verse>.m4a:
 *   sa — human Sanskrit chant recordings (HuggingFace JDhruv14/Bhagavad-Gita_Audio,
 *        Apache-2.0, re-encoded mono AAC)
 *   hi — app-prepared narration (example + action step), neural voice
 *   en — app-prepared narration, neural voice
 *
 * Files are generated locally by scripts/fetch_sanskrit_audio.py and
 * scripts/generate_narration_audio.py. When a file is missing (fresh clone
 * that has not run the pipeline) playback resolves `false` and the caller
 * falls back to the device TTS voice — never throws.
 *
 * NOTE: Chromium fires the `play` event optimistically (before the media
 * request completes), so "playback really started" is detected via the
 * `playing` event, and a guard timer releases callers when nothing ever
 * starts (e.g. a 404 media request).
 */

export type AudioKind = "sa" | "hi" | "en";

export interface PlayAudioOptions {
  rate?: number;
  onEnded?: () => void;
}

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;

export function audioUrlFor(kind: AudioKind, verseId: string): string {
  return `/audio/${kind}/${verseId}.m4a`;
}

export function stopAudio(): void {
  if (!el) return;
  try {
    el.pause();
    el.removeAttribute("src");
    el.load();
  } catch {
    /* element already gone */
  }
  currentUrl = null;
}

export function isAudioPlaying(): boolean {
  return Boolean(el?.src) && Boolean(el && !el.paused);
}

/** Clamp a narration speed to what both Audio and the TTS API accept. */
function clampRate(rate: number | undefined): number {
  const r = typeof rate === "number" && Number.isFinite(rate) ? rate : 1;
  return Math.min(2, Math.max(0.5, r));
}

const START_GUARD_MS = 10_000;

/**
 * Try to play a recorded audio file. Resolves `true` once audio is actually
 * rendering (`playing` event), `false` when the file is missing/undecodable
 * or playback never starts within the guard window.
 */
export function playAudioFile(url: string, opts: PlayAudioOptions = {}): Promise<boolean> {
  stopAudio();
  if (typeof window === "undefined" || typeof Audio === "undefined") return Promise.resolve(false);

  return new Promise((resolve) => {
    let settled = false;
    let rendering = false;
    const audio = el ?? new Audio();
    el = audio;
    audio.preload = "auto";
    audio.playbackRate = clampRate(opts.rate);

    const guard = window.setTimeout(() => {
      if (!settled && !rendering) {
        stopAudio();
        finish(false);
      }
    }, START_GUARD_MS);

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(guard);
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      resolve(ok);
    };

    audio.onplaying = () => {
      rendering = true;
      currentUrl = url;
      finish(true);
    };
    audio.onended = () => {
      currentUrl = null;
      opts.onEnded?.();
    };
    audio.onerror = () => {
      // Failure after real playback began must still release the caller.
      if (rendering) {
        currentUrl = null;
        opts.onEnded?.();
      }
      finish(false);
    };

    audio.src = url;
    audio.load();
    void audio.play().catch(() => finish(false));
  });
}
