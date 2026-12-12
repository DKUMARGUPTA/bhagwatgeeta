/**
 * Mode-aware data loading for the test harnesses (FIX PASS 2, Task 0e).
 *
 * GITA_DATA_MODE=release (default) -> public/data   (release-safe, committed)
 * GITA_DATA_MODE=dev               -> public/data-dev (full dataset, git-ignored,
 *                                     regenerated locally by build-release-data.mjs)
 *
 * The harnesses must run identically in both modes so the ranking delta of the
 * stripped hindi/english fields is measurable (Task 0e).
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export type DataMode = "release" | "dev";

export const DATA_MODE: DataMode = process.env.GITA_DATA_MODE === "dev" ? "dev" : "release";

export const DATA_DIR = join(root, "public", DATA_MODE === "dev" ? "data-dev" : "data");

export function dataFile(name: string): string {
  return join(DATA_DIR, name);
}

/** Load a JSON file from the active mode's data directory. Throws when missing. */
export function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(dataFile(name), "utf8")) as T;
}

/** Load all 18 chapter files that exist in the active mode's data directory. */
export function loadVerses<T>(): T[] {
  const verses: T[] = [];
  for (let c = 1; c <= 18; c++) {
    const p = dataFile(`ch${String(c).padStart(2, "0")}.json`);
    if (!existsSync(p)) continue;
    const ch = JSON.parse(readFileSync(p, "utf8")) as { verses: T[] };
    verses.push(...ch.verses);
  }
  return verses;
}
