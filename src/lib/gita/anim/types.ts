/**
 * Scene DSL for the deterministic Shloka -> Scene engine.
 * Scenes are plain JSON; the player renders them with SVG + Web Animations API.
 * No AI is involved anywhere in this pipeline.
 */

export const SCENE_TEMPLATES = [
  "dialogue",
  "single-symbol",
  "transformation",
  "cycle",
  "cause-effect",
  "contrast",
  "expansion",
] as const;

export type SceneTemplate = (typeof SCENE_TEMPLATES)[number];

export const SCENE_ACTIONS = [
  "fadeIn",
  "fadeOut",
  "move",
  "scale",
  "glow",
  "reveal",
  "morph",
  "particles",
  "camera.pan",
  "camera.zoom",
  "highlight",
  "pulse",
] as const;

export type SceneAction = (typeof SCENE_ACTIONS)[number];

export interface SceneBeat {
  /** Seconds from scene start. */
  at: number;
  /** Action name from SCENE_ACTIONS. */
  do: SceneAction;
  /** Element id on the stage (cast/prop/motif/line id). */
  target?: string;
  /** Source asset for morph, or origin for move ("off-left" | "off-right" | "center"). */
  from?: string;
  to?: string;
  /** Numeric parameter (zoom factor, glow strength, particle count). */
  value?: number;
  /** Caption text for reveal beats. */
  text?: string;
  /** Seconds. */
  duration?: number;
  /** CSS easing name (subset). */
  ease?: "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out";
}

export interface SceneSpec {
  template: SceneTemplate;
  mood: string;
  cast?: string[];
  props?: string[];
  beats: SceneBeat[];
}

export const SCENE_EASINGS: Record<string, string> = {
  linear: "linear",
  ease: "ease",
  "ease-in": "cubic-bezier(0.4, 0, 1, 1)",
  "ease-out": "cubic-bezier(0, 0, 0.2, 1)",
  "ease-in-out": "cubic-bezier(0.4, 0, 0.2, 1)",
};
