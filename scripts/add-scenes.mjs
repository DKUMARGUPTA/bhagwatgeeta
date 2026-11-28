/**
 * Injects hand-authored SceneSpec JSON for six landmark verses.
 * Deterministic DSL only — no AI anywhere. Run: bun run scripts/add-scenes.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const CHAIN = ["चिंतन", "आसक्ति", "कामना", "क्रोध", "मोह", "स्मृति-भ्रम", "पतन"];

const chainBeats = (start, emphasise) => {
  const beats = [
    { at: start, do: "fadeIn", target: "chain", duration: 0.8, ease: "ease-out" },
  ];
  CHAIN.forEach((label, i) => {
    const at = start + 0.8 + i * 0.95;
    beats.push({ at, do: "reveal", target: `chain-n${i + 1}`, duration: 0.5, ease: "ease-out" });
    beats.push({
      at: at + 0.1,
      do: i === emphasise ? "highlight" : "glow",
      target: `chain-n${i + 1}`,
      value: i === emphasise ? 2 : 1.4,
      duration: i === emphasise ? 1.4 : 0.8,
    });
  });
  return beats;
};

const SCENES = {
  "2.22": {
    template: "transformation",
    mood: "wisdom",
    cast: [],
    props: ["garment", "light-orb"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.1, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "sun", duration: 1.4, ease: "ease-out" },
      { at: 0.5, do: "glow", target: "sun", value: 1.2, duration: 2.2 },
      { at: 0.7, do: "fadeIn", target: "ground", duration: 1.1, ease: "ease-out" },
      { at: 1.6, do: "fadeIn", target: "deha", duration: 1.2, ease: "ease-out" },
      { at: 1.8, do: "reveal", target: "line-0", duration: 0.9, ease: "ease-out" },
      { at: 3.0, do: "fadeOut", target: "deha", duration: 1.4, ease: "ease-in" },
      { at: 3.2, do: "morph", target: "atma-orb", from: "deha", to: "light-orb", duration: 1.8, ease: "ease-in-out" },
      { at: 3.4, do: "reveal", target: "line-1", duration: 0.9, ease: "ease-out" },
      { at: 4.2, do: "glow", target: "atma-orb", value: 1.55, duration: 2.2 },
      { at: 4.6, do: "particles", target: "particles", value: 20, duration: 2.4 },
      { at: 5.2, do: "reveal", target: "line-2", duration: 0.9, ease: "ease-out" },
      { at: 6.6, do: "camera.zoom", target: "stage", value: 1.05, duration: 2.4, ease: "ease-in-out" },
    ],
  },
  "2.47": {
    template: "dialogue",
    mood: "action",
    cast: ["krishna", "arjuna"],
    props: ["wheel", "bow"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "sun", duration: 1.3, ease: "ease-out" },
      { at: 0.6, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      { at: 1.0, do: "fadeIn", target: "chariot", duration: 1.3, ease: "ease-out" },
      { at: 1.2, do: "fadeIn", target: "horses", duration: 1.1, ease: "ease-out" },
      { at: 1.5, do: "fadeIn", target: "arjuna", duration: 1.0, ease: "ease-out" },
      { at: 1.8, do: "fadeIn", target: "krishna", duration: 1.0, ease: "ease-out" },
      { at: 2.0, do: "reveal", target: "line-0", duration: 0.9, ease: "ease-out" },
      { at: 2.6, do: "highlight", target: "krishna", duration: 1.3 },
      { at: 3.0, do: "reveal", target: "line-1", duration: 0.9, ease: "ease-out" },
      { at: 3.4, do: "glow", target: "chariot", value: 1.25, duration: 1.8 },
      { at: 3.8, do: "particles", target: "particles", value: 16, duration: 2.2 },
      { at: 4.6, do: "camera.zoom", target: "stage", value: 1.06, duration: 2.4, ease: "ease-in-out" },
    ],
  },
  "2.62": {
    template: "cause-effect",
    mood: "anger",
    cast: [],
    props: ["wind-lines"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "sun", duration: 1.2, ease: "ease-out" },
      { at: 0.5, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      ...chainBeats(1.4, 3),
      { at: 5.0, do: "fadeIn", target: "motif-0", duration: 1.0, ease: "ease-out" },
      { at: 5.4, do: "glow", target: "motif-0", value: 1.3, duration: 1.6 },
      { at: 5.8, do: "camera.zoom", target: "stage", value: 1.05, duration: 2.2, ease: "ease-in-out" },
    ],
  },
  "2.63": {
    template: "cause-effect",
    mood: "anger",
    cast: [],
    props: ["fire"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "moon", duration: 1.2, ease: "ease-out" },
      { at: 0.5, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      ...chainBeats(1.4, 6),
      { at: 5.0, do: "fadeIn", target: "motif-0", duration: 1.0, ease: "ease-out" },
      { at: 5.4, do: "glow", target: "motif-0", value: 1.35, duration: 1.6 },
      { at: 5.8, do: "camera.zoom", target: "stage", value: 1.05, duration: 2.2, ease: "ease-in-out" },
    ],
  },
  "4.7": {
    template: "contrast",
    mood: "hope",
    cast: [],
    props: ["sun"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "moon", duration: 1.2, ease: "ease-out" },
      { at: 0.5, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      { at: 1.2, do: "fadeIn", target: "dark-half", duration: 1.0, ease: "ease-out" },
      { at: 1.4, do: "reveal", target: "line-0", duration: 0.9, ease: "ease-out" },
      { at: 2.4, do: "fadeIn", target: "light-half", duration: 1.6, ease: "ease-out" },
      { at: 2.8, do: "camera.pan", target: "stage", value: 0.12, duration: 2.4, ease: "ease-in-out" },
      { at: 3.0, do: "reveal", target: "line-1", duration: 0.9, ease: "ease-out" },
      { at: 3.4, do: "glow", target: "light-half", value: 1.3, duration: 2 },
      { at: 3.8, do: "particles", target: "particles", value: 18, duration: 2.4 },
      { at: 4.8, do: "camera.zoom", target: "stage", value: 1.05, duration: 2.2, ease: "ease-in-out" },
    ],
  },
  "6.5": {
    template: "contrast",
    mood: "wisdom",
    cast: [],
    props: ["diya"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "moon", duration: 1.2, ease: "ease-out" },
      { at: 0.5, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      { at: 1.2, do: "fadeIn", target: "dark-half", duration: 1.0, ease: "ease-out" },
      { at: 1.5, do: "fadeIn", target: "light-half", duration: 1.6, ease: "ease-out" },
      { at: 1.8, do: "reveal", target: "line-0", duration: 0.9, ease: "ease-out" },
      { at: 2.6, do: "fadeIn", target: "motif-0", duration: 1.0, ease: "ease-out" },
      { at: 3.0, do: "glow", target: "motif-0", value: 1.45, duration: 2 },
      { at: 3.2, do: "reveal", target: "line-1", duration: 0.9, ease: "ease-out" },
      { at: 3.8, do: "particles", target: "particles", value: 14, duration: 2.2 },
      { at: 4.8, do: "camera.zoom", target: "stage", value: 1.06, duration: 2.2, ease: "ease-in-out" },
    ],
  },
  "11.32": {
    template: "expansion",
    mood: "time",
    cast: [],
    props: ["wheel"],
    beats: [
      { at: 0, do: "fadeIn", target: "sky", duration: 1.0, ease: "ease-out" },
      { at: 0.3, do: "fadeIn", target: "moon", duration: 1.2, ease: "ease-out" },
      { at: 0.5, do: "fadeIn", target: "ground", duration: 1.0, ease: "ease-out" },
      { at: 1.2, do: "fadeIn", target: "silhouette", duration: 1.2, ease: "ease-out" },
      { at: 1.6, do: "reveal", target: "line-0", duration: 0.9, ease: "ease-out" },
      { at: 2.2, do: "scale", target: "silhouette", value: 1.55, duration: 3.0, ease: "ease-in-out" },
      { at: 2.6, do: "fadeIn", target: "cosmos", duration: 2.2, ease: "ease-out" },
      { at: 3.2, do: "particles", target: "particles", value: 30, duration: 2.8 },
      { at: 3.6, do: "reveal", target: "line-1", duration: 0.9, ease: "ease-out" },
      { at: 4.4, do: "fadeIn", target: "motif-0", duration: 1.0, ease: "ease-out" },
      { at: 4.8, do: "camera.zoom", target: "stage", value: 1.07, duration: 2.4, ease: "ease-in-out" },
    ],
  },
};

for (const file of ["ch02.json", "ch04.json", "ch06.json", "ch11.json"]) {
  const path = join(dataDir, file);
  const json = JSON.parse(readFileSync(path, "utf8"));
  let changed = 0;
  for (const verse of json.verses) {
    const scene = SCENES[verse.id];
    if (!scene || verse.scene) continue;
    verse.scene = scene;
    changed += 1;
  }
  if (changed > 0) writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  console.log(`${file}: ${changed} scene(s) added`);
}
