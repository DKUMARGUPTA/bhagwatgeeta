import { SCENE_ACTIONS, SCENE_TEMPLATES, type SceneBeat, type SceneSpec } from "./types";

export interface ValidationResult {
  ok: boolean;
  scene: SceneSpec | null;
  issues: string[];
  fixes: string[];
}

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/**
 * Validates a raw scene object. Tolerant by design: small problems
 * (bad timings, unknown targets, out-of-order beats) are auto-fixed;
 * structural problems (unknown template/action, missing beats) reject the scene.
 */
export function validateScene(raw: unknown): ValidationResult {
  const issues: string[] = [];
  const fixes: string[] = [];

  if (typeof raw !== "object" || raw === null) {
    return { ok: false, scene: null, issues: ["scene is not an object"], fixes };
  }
  const input = raw as Record<string, unknown>;

  const template = input.template;
  if (typeof template !== "string" || !SCENE_TEMPLATES.includes(template as never)) {
    return {
      ok: false,
      scene: null,
      issues: [`unknown template: ${String(template)}`],
      fixes,
    };
  }

  const mood = typeof input.mood === "string" ? input.mood : "";
  if (!mood) {
    return { ok: false, scene: null, issues: ["missing mood"], fixes };
  }

  const cast = Array.isArray(input.cast)
    ? input.cast.filter((c): c is string => typeof c === "string")
    : [];
  const props = Array.isArray(input.props)
    ? input.props.filter((p): p is string => typeof p === "string")
    : [];

  if (!Array.isArray(input.beats) || input.beats.length === 0) {
    return { ok: false, scene: null, issues: ["beats missing or empty"], fixes };
  }

  const beats: SceneBeat[] = [];
  for (const [i, rawBeat] of input.beats.entries()) {
    if (typeof rawBeat !== "object" || rawBeat === null) {
      issues.push(`beat ${i} is not an object — skipped`);
      continue;
    }
    const b = rawBeat as Record<string, unknown>;
    const action = b.do;
    if (typeof action !== "string" || !SCENE_ACTIONS.includes(action as never)) {
      issues.push(`beat ${i} has unknown action "${String(action)}" — skipped`);
      continue;
    }
    const at = isFiniteNumber(b.at) ? Math.max(0, Math.min(b.at, 90)) : i * 0.6;
    if (!isFiniteNumber(b.at)) fixes.push(`beat ${i}: "at" defaulted to ${at}`);
    else if (b.at !== at) fixes.push(`beat ${i}: "at" clamped to ${at}`);

    const beat: SceneBeat = { do: action as SceneBeat["do"], at };

    if (typeof b.target === "string" && b.target) beat.target = b.target;
    if (typeof b.from === "string") beat.from = b.from;
    if (typeof b.to === "string") beat.to = b.to;
    if (typeof b.text === "string") beat.text = b.text;
    if (isFiniteNumber(b.value)) beat.value = b.value;
    if (typeof b.ease === "string") beat.ease = b.ease as SceneBeat["ease"];

    beat.duration = isFiniteNumber(b.duration) ? Math.max(0.1, Math.min(b.duration, 12)) : 0.8;

    const needsTarget = [
      "move",
      "scale",
      "glow",
      "reveal",
      "morph",
      "highlight",
      "pulse",
      "fadeIn",
      "fadeOut",
    ].includes(action);
    if (needsTarget && !beat.target) {
      issues.push(`beat ${i} (${action}) has no target — skipped`);
      continue;
    }
    beats.push(beat);
  }

  if (beats.length === 0) {
    return { ok: false, scene: null, issues, fixes: [...fixes, "no valid beats remained"] };
  }

  const sorted = [...beats].sort((a, b) => a.at - b.at);
  if (sorted.some((b, i) => b !== beats[i])) {
    fixes.push("beats reordered by time");
  }

  return {
    ok: true,
    scene: { template: template as SceneSpec["template"], mood, cast, props, beats: sorted },
    issues,
    fixes,
  };
}
