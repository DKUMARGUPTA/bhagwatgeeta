/**
 * On-device text-to-speech via the Web Speech API.
 * No network calls of our own; voices are provided by the user's OS/browser.
 * Sanskrit has no reliable system voice, so it falls back to a Hindi voice
 * (closest phonetic inventory) — the UI states this honestly.
 */

export type SpeechLang = "sa" | "hi" | "en";
export type VoiceGender = "female" | "male";

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  gender?: VoiceGender;
  voiceURI?: string;
  /** Word-boundary callback for line-synced highlighting. May not fire on every platform. */
  onBoundary?: (charIndex: number) => void;
}

const LANG_CODE: Record<SpeechLang, string> = {
  sa: "hi-IN",
  hi: "hi-IN",
  en: "en-IN",
};

const FEMALE_HINTS = /female|woman|girl|neerja|swara|adhira|kabir|महिला|स्त्री|पुरुष|किशोर/i;
const MALE_HINTS = /male|man|boy|hemant|prabhat|अर्जुन|पुरुष/i;

let voicesCache: SpeechSynthesisVoice[] = [];
let voicesLoaded = false;

function supported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

export function isSpeechSupported(): boolean {
  return supported();
}

export function loadVoices(): SpeechSynthesisVoice[] {
  if (!supported()) return [];
  if (!voicesLoaded) {
    voicesCache = window.speechSynthesis.getVoices();
    if (voicesCache.length > 0) voicesLoaded = true;
  }
  return voicesCache;
}

export function voicesFor(lang: SpeechLang): SpeechSynthesisVoice[] {
  const voices = loadVoices();
  const code = LANG_CODE[lang];
  const exact = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === code.toLowerCase());
  if (exact.length > 0) return exact;
  const prefix = code.split("-")[0].toLowerCase();
  return voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(prefix));
}

export function pickVoice(lang: SpeechLang, gender?: VoiceGender, voiceURI?: string): SpeechSynthesisVoice | null {
  if (!supported()) return null;
  const voices = loadVoices();
  if (voiceURI) {
    const found = voices.find((v) => v.voiceURI === voiceURI);
    if (found) return found;
  }
  const pool = voicesFor(lang);
  if (pool.length === 0) return null;
  if (gender === "female") {
    const female = pool.find((v) => FEMALE_HINTS.test(v.name));
    if (female) return female;
  }
  if (gender === "male") {
    const male = pool.find((v) => MALE_HINTS.test(v.name) && !FEMALE_HINTS.test(v.name));
    if (male) return male;
  }
  return pool[0] ?? null;
}

let currentUtterance: SpeechSynthesisUtterance | null = null;

export function cancelSpeech(): void {
  if (!supported()) return;
  window.speechSynthesis.cancel();
  currentUtterance = null;
}

/** Speak text. Resolves when playback ends or is cancelled. */
export function speak(text: string, lang: SpeechLang, options: SpeakOptions = {}): Promise<void> {
  if (!supported()) return Promise.resolve();
  cancelSpeech();

  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANG_CODE[lang];
    utterance.rate = options.rate ?? 0.92;
    utterance.pitch = options.pitch ?? 1;
    const voice = pickVoice(lang, options.gender, options.voiceURI);
    if (voice) utterance.voice = voice;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    if (options.onBoundary) {
      utterance.onboundary = (event: SpeechSynthesisEvent) => {
        if (typeof event.charIndex === "number") options.onBoundary?.(event.charIndex);
      };
    }
    currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
  });
}

export function isSpeaking(): boolean {
  if (!supported()) return false;
  return window.speechSynthesis.speaking;
}
