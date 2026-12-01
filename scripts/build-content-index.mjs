#!/usr/bin/env bun
/**
 * Content indexer — computes sha256 + byte size for every text-only JSON file
 * in public/data and writes them back into public/data/index.json.
 *
 * Run: bun run scripts/build-content-index.mjs
 *      bun run scripts/build-content-index.mjs --release   (also runs release-check.ts)
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");
const indexPath = join(dataDir, "index.json");

const index = JSON.parse(readFileSync(indexPath, "utf8"));
const files = {};

for (const name of readdirSync(dataDir)) {
  if (!name.endsWith(".json") || name === "index.json") continue;
  const buf = readFileSync(join(dataDir, name));
  files[name] = {
    sha256: createHash("sha256").update(buf).digest("hex"),
    bytes: statSync(join(dataDir, name)).size,
  };
}

index.files = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
index.updated_at = new Date().toISOString().slice(0, 10);

// meta_status_counts (ADDENDUM v2 §3.3) — computed from the chapter files so
// index.json stays the single source of truth for content status.
{
  const counts = { curated: 0, draft: 0, fallback: 0 };
  for (const name of Object.keys(files)) {
    const m = /^ch(\d+)\.json$/.exec(name);
    if (!m) continue;
    const ch = JSON.parse(readFileSync(join(dataDir, name), "utf8"));
    for (const v of ch.verses) {
      const status = v.meta_status ?? "draft";
      counts[status] = (counts[status] ?? 0) + 1;
    }
  }
  index.meta_status_counts = counts;
}

// meaning_status_counts (FIX PASS 2 Task 3) — clean-room meaning coverage.
{
  const counts = { draft: 0, verified: 0, needs_review: 0, none: 0 };
  for (const name of Object.keys(files)) {
    const m = /^ch(\d+)\.json$/.exec(name);
    if (!m) continue;
    const ch = JSON.parse(readFileSync(join(dataDir, name), "utf8"));
    for (const v of ch.verses) {
      if (!v.meaning_hi) counts.none += 1;
      else counts[v.meaning_status ?? "draft"] = (counts[v.meaning_status ?? "draft"] ?? 0) + 1;
    }
  }
  index.meaning_status_counts = counts;
}

writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");

let total = 0;
for (const f of Object.values(files)) total += f.bytes;
console.log(`Indexed ${Object.keys(files).length} content files (${(total / 1024).toFixed(1)} KB) -> index.json`);
for (const [name, meta] of Object.entries(files)) {
  console.log(`  ${name.padEnd(18)} ${String(meta.bytes).padStart(6)} B  ${meta.sha256.slice(0, 12)}`);
}

if (process.argv.includes("--release")) {
  console.log("\nRunning release gate (scripts/release-check.ts)...");
  try {
    execFileSync("bun", ["scripts/release-check.ts"], { stdio: "inherit", cwd: root });
  } catch {
    console.error("RELEASE GATE FAILED — do not ship this data.");
    process.exitCode = 1;
  }
}
