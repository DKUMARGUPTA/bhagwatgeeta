import type { GitaVerse, Motifs } from "../types";
import { normalizeText, tokenize } from "../text";
import type { SceneBeat, SceneSpec, SceneTemplate } from "./types";

/** Emotion (DB vocabulary) -> mood palette key (motifs.json). */
const EMOTION_MOOD: Record<string, string> = {
  anger: "anger",
  fear: "fear",
  grief: "calm",
  sadness: "calm",
  anxiety: "restlessness",
  loneliness: "calm",
  jealousy: "anger",
  guilt: "wisdom",
  shame: "fear",
  "self-doubt": "wisdom",
  overwhelm: "fear",
  restlessness: "restlessness",
  hopelessness: "fear",
  motivation: "hope",
  confusion: "restlessness",
  love: "hope",
  joy: "hope",
  death: "time",
  stress: "restlessness",
  pressure: "fear",
  discipline: "action",
  distraction: "restlessness",
  "letting-go": "wisdom",
  relief: "hope",
  surrender: "wisdom",
  devotion: "wisdom",
  faith: "hope",
  courage: "action",
  awe: "expansion",
  dread: "fear",
  urgency: "action",
  burden: "fear",
  exhaustion: "fear",
  comparison: "anger",
  irritation: "anger",
  craving: "anger",
  regret: "wisdom",
  injustice: "anger",
  despair: "fear",
  helplessness: "fear",
  pain: "fear",
  worry: "restlessness",
  insecurity: "fear",
  attachment: "anger",
  desire: "anger",
  delusion: "fear",
  memory: "wisdom",
  decision: "wisdom",
  downfall: "anger",
  authenticity: "hope",
  "self-worth": "wisdom",
  impermanence: "calm",
  endurance: "wisdom",
  equanimity: "calm",
  senses: "calm",
  soul: "wisdom",
  change: "transformation",
  rebirth: "transformation",
  karma: "action",
  work: "action",
  results: "action",
  detachment: "wisdom",
  action: "action",
  duty: "action",
  focus: "wisdom",
  practice: "wisdom",
  meditation: "wisdom",
  "self-talk": "wisdom",
  "self-discipline": "action",
  growth: "hope",
  time: "time",
  mortality: "time",
  destiny: "time",
  dharma: "hope",
  justice: "hope",
  renewal: "hope",
  purpose: "wisdom",
  direction: "wisdom",
  surrender2: "wisdom",
  forgiveness: "wisdom",
  provision: "hope",
  devotion2: "wisdom",
  hope: "hope",
  expansion: "expansion",
  transformation: "transformation",
  calm: "calm",
  wisdom: "wisdom",
  purification: "purification",
};

/** Verse-shape hints for known verses; everything else falls back to motifs. */
const TEMPLATE_BY_VERSE: Record<string, SceneTemplate> = {
  "2.14": "cycle",
  "2.22": "transformation",
  "2.47": "dialogue",
  "2.62": "cause-effect",
  "2.63": "cause-effect",
  "3.35": "contrast",
  "4.7": "contrast",
  "6.5": "contrast",
  "6.35": "single-symbol",
  "9.22": "dialogue",
  "11.32": "expansion",
  "18.66": "transformation",
};

function moodFor(verse: GitaVerse): string {
  for (const emotion of verse.emotions) {
    const mood = EMOTION_MOOD[emotion];
    if (mood) return mood;
  }
  for (const theme of verse.themes) {
    const mood = EMOTION_MOOD[theme];
    if (mood) return mood;
  }
  return "wisdom";
}

function templateFor(verse: GitaVerse): SceneTemplate {
  const hinted = TEMPLATE_BY_VERSE[verse.id];
  if (hinted) return hinted;
  if (verse.emotions.includes("death") || verse.themes.includes("rebirth")) return "transformation";
  return "single-symbol";
}

const motifIndexCache = new Map<string, string>();

/** Match Sanskrit/Hindi tokens against the deterministic motif dictionary. */
export function motifsForVerse(verse: GitaVerse, motifs: Motifs): string[] {
  if (motifIndexCache.size === 0) {
    for (const key of Object.keys(motifs.motifs)) {
      motifIndexCache.set(normalizeText(key), key);
    }
  }
  const tokens = new Set([
    ...tokenize(normalizeText(verse.sanskrit)),
    ...tokenize(normalizeText(verse.hindi)),
    ...tokenize(normalizeText(verse.meaning_hi ?? "")),
    ...verse.words.map((w) => normalizeText(w.w)),
  ]);

  const found: string[] = [];
  for (const token of tokens) {
    if (token.length < 2) continue;
    const exact = motifIndexCache.get(token);
    if (exact) {
      if (!found.includes(exact)) found.push(exact);
      if (found.length >= 3) return found;
      continue;
    }
    for (const [norm, key] of motifIndexCache) {
      if (norm.length >= 3 && (token.includes(norm) || norm.includes(token))) {
        if (!found.includes(key)) found.push(key);
        break;
      }
    }
    if (found.length >= 3) return found;
  }
  return found;
}

function assetForMotif(motifKey: string, motifs: Motifs): string {
  return motifs.motifs[motifKey]?.asset ?? "light-orb";
}

/**
 * Deterministically composes a SceneSpec for any verse.
 * Same verse + same motifs.json => same scene, every time.
 */
export function composeScene(verse: GitaVerse, motifs: Motifs): SceneSpec {
  const mood = moodFor(verse);
  const template = templateFor(verse);
  const motifKeys = motifsForVerse(verse, motifs);
  const props = motifKeys.map((k) => assetForMotif(k, motifs));

  const beats: SceneBeat[] = [];
  const nightMoods = new Set(["fear", "time", "calm"]);
  const celestial = nightMoods.has(mood) ? "moon" : "sun";

  // 1. Backdrop + celestial body
  beats.push({ at: 0, do: "fadeIn", target: "sky", duration: 1.2, ease: "ease-out" });
  beats.push({ at: 0.4, do: "fadeIn", target: celestial, duration: 1.6, ease: "ease-out" });
  beats.push({ at: 0.6, do: "glow", target: celestial, value: 1.15, duration: 2.4 });

  // 2. Ground
  beats.push({ at: 0.8, do: "fadeIn", target: "ground", duration: 1.2, ease: "ease-out" });

  let t = 1.6;

  switch (template) {
    case "dialogue": {
      beats.push({ at: t, do: "fadeIn", target: "chariot", duration: 1.4, ease: "ease-out" });
      beats.push({ at: t + 0.3, do: "fadeIn", target: "arjuna", duration: 1.2, ease: "ease-out" });
      beats.push({ at: t + 0.6, do: "fadeIn", target: "krishna", duration: 1.2, ease: "ease-out" });
      beats.push({ at: t + 1.0, do: "highlight", target: "krishna", duration: 1.2 });
      t += 2.4;
      break;
    }
    case "transformation": {
      beats.push({ at: t, do: "fadeIn", target: "deha", duration: 1.2, ease: "ease-out" });
      beats.push({ at: t + 1.4, do: "fadeOut", target: "deha", duration: 1.4, ease: "ease-in" });
      beats.push({
        at: t + 1.6,
        do: "morph",
        target: "atma-orb",
        from: "deha",
        to: "light-orb",
        duration: 1.8,
        ease: "ease-in-out",
      });
      beats.push({ at: t + 2.4, do: "glow", target: "atma-orb", value: 1.5, duration: 2 });
      t += 3.6;
      break;
    }
    case "cycle": {
      beats.push({ at: t, do: "fadeIn", target: "wheel", duration: 1.2, ease: "ease-out" });
      beats.push({ at: t + 0.6, do: "scale", target: "wheel", value: 1.15, duration: 2.4, ease: "ease-in-out" });
      beats.push({ at: t + 0.8, do: "pulse", target: "wheel", value: 3, duration: 4 });
      t += 3.2;
      break;
    }
    case "cause-effect": {
      beats.push({ at: t, do: "fadeIn", target: "chain", duration: 0.8, ease: "ease-out" });
      const chainIds = ["chain-n1", "chain-n2", "chain-n3", "chain-n4", "chain-n5", "chain-n6", "chain-n7"];
      chainIds.forEach((id, i) => {
        beats.push({ at: t + 0.6 + i * 0.85, do: "reveal", target: id, duration: 0.5, ease: "ease-out" });
        beats.push({ at: t + 0.7 + i * 0.85, do: "glow", target: id, value: 1.4, duration: 0.7 });
      });
      t += 0.6 + chainIds.length * 0.85 + 0.4;
      break;
    }
    case "contrast": {
      beats.push({ at: t, do: "fadeIn", target: "dark-half", duration: 1.0, ease: "ease-out" });
      beats.push({ at: t + 0.8, do: "fadeIn", target: "light-half", duration: 1.4, ease: "ease-out" });
      beats.push({ at: t + 1.6, do: "camera.pan", target: "stage", value: 0.12, duration: 2.2, ease: "ease-in-out" });
      t += 3.0;
      break;
    }
    case "expansion": {
      beats.push({ at: t, do: "fadeIn", target: "silhouette", duration: 1.2, ease: "ease-out" });
      beats.push({ at: t + 0.8, do: "scale", target: "silhouette", value: 1.6, duration: 3.2, ease: "ease-in-out" });
      beats.push({ at: t + 1.4, do: "fadeIn", target: "cosmos", duration: 2.4, ease: "ease-out" });
      beats.push({ at: t + 2.2, do: "particles", target: "cosmos", value: 26, duration: 3 });
      t += 3.8;
      break;
    }
    default: {
      // single-symbol focus
      beats.push({ at: t, do: "fadeIn", target: "motif-0", duration: 1.4, ease: "ease-out" });
      beats.push({ at: t + 0.8, do: "glow", target: "motif-0", value: 1.4, duration: 2.2 });
      beats.push({ at: t + 1.0, do: "scale", target: "motif-0", value: 1.18, duration: 2, ease: "ease-in-out" });
      t += 3.0;
      break;
    }
  }

  // Extra motifs as supporting symbols
  props.slice(1, 3).forEach((_, i) => {
    const target = `motif-${i + 1}`;
    beats.push({ at: t + i * 1.2, do: "fadeIn", target, duration: 1.0, ease: "ease-out" });
    beats.push({ at: t + i * 1.2 + 0.4, do: "glow", target, value: 1.25, duration: 1.6 });
  });
  if (props.length > 1) t += 1.2;

  // Particles for mood texture
  beats.push({ at: t, do: "particles", target: "particles", value: 18, duration: 2.6 });
  t += 1.6;

  // 3. Sanskrit line reveals + caption
  const lines = verse.sanskrit.split("\n").filter(Boolean);
  lines.forEach((_, i) => {
    beats.push({ at: t + i * 1.5, do: "reveal", target: `line-${i}`, duration: 0.9, ease: "ease-out" });
  });
  t += lines.length * 1.5 + 0.4;
  beats.push({ at: t, do: "reveal", target: "caption-meaning", text: verse.hindi || verse.meaning_hi, duration: 1.2, ease: "ease-out" });
  t += 1.6;
  beats.push({ at: t, do: "reveal", target: "caption-action", text: verse.action_step_hi, duration: 1.2, ease: "ease-out" });
  t += 1.8;

  beats.push({ at: t, do: "camera.zoom", target: "stage", value: 1.06, duration: 2.2, ease: "ease-in-out" });

  return { template, mood, cast: template === "dialogue" ? ["krishna", "arjuna"] : [], props, beats };
}
