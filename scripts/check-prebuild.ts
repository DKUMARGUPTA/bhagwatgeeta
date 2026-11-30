/**
 * PREBUILD GUARD (FIX PASS 2, Task 0c).
 *
 * Wired as the `prebuild` npm script: it runs the release gate and then
 * hard-fails the build if a dev/release mixup is about to happen:
 *   1. NEXT_PUBLIC_CONTENT_MODE=dev must never be set for a production build
 *      (the export would load the git-ignored full dataset from /data-dev).
 *   2. public/data-dev must not exist at build time — with a static export,
 *      everything under public/ is copied verbatim into out/, so a leftover
 *      dev folder would ship restricted translations to end users.
 *
 * Run: bun scripts/check-prebuild.ts   (also via `bun run build`)
 */
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const errors: string[] = [];

if (process.env.NEXT_PUBLIC_CONTENT_MODE === "dev") {
  errors.push(
    "NEXT_PUBLIC_CONTENT_MODE=dev is set — release builds must use release data. Unset it and rebuild."
  );
}

if (existsSync(join(root, "public", "data-dev"))) {
  errors.push(
    "public/data-dev exists — it would be copied into the static export and ship restricted content. Delete it (it is regenerated locally by scripts/build-release-data.mjs) and rebuild."
  );
}

if (errors.length > 0) {
  console.error("=== PREBUILD GUARD: FAIL ===");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("PREBUILD GUARD: ok (release mode, no data-dev in public/)");
