"use client";

import type { Lang } from "./store";

export interface CinemaCaption {
  t: number;
  text: string;
}

export interface CinemaScene {
  image: string;
  ken: "in" | "out" | "left" | "right";
  audio_hi: string;
  audio_en: string;
  dur_hi: number;
  dur_en: number;
  captions_hi: CinemaCaption[];
  captions_en: CinemaCaption[];
}

export interface CinemaStory {
  id: string;
  title_hi: string;
  title_en: string;
  tagline_hi: string;
  tagline_en: string;
  chapter: number;
  verse_ids: string[];
  cover: string;
  scenes: CinemaScene[];
}

export interface CinemaManifest {
  version: number;
  stories: CinemaStory[];
}

let cache: CinemaManifest | null = null;
let inflight: Promise<CinemaManifest> | null = null;

export function loadCinema(): Promise<CinemaManifest> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = fetch("/cinema/cinema.json")
    .then((r) => {
      if (!r.ok) throw new Error(`cinema manifest ${r.status}`);
      return r.json() as Promise<CinemaManifest>;
    })
    .then((m) => {
      cache = m;
      return m;
    })
    .catch((e) => {
      inflight = null;
      throw e;
    });
  return inflight;
}

export function sceneTitle(story: CinemaStory, lang: Lang): string {
  return lang === "hi" ? story.title_hi : story.title_en;
}

export function sceneTagline(story: CinemaStory, lang: Lang): string {
  return lang === "hi" ? story.tagline_hi : story.tagline_en;
}

export function sceneAudio(scene: CinemaScene, lang: Lang): string {
  return lang === "hi" ? scene.audio_hi : scene.audio_en;
}

export function sceneDuration(scene: CinemaScene, lang: Lang): number {
  return (lang === "hi" ? scene.dur_hi : scene.dur_en) || 8;
}

export function sceneCaptions(scene: CinemaScene, lang: Lang): CinemaCaption[] {
  return lang === "hi" ? scene.captions_hi : scene.captions_en;
}

export function storyDuration(story: CinemaStory, lang: Lang): number {
  return story.scenes.reduce((acc, s) => acc + sceneDuration(s, lang), 0);
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
