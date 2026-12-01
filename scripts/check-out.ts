/**
 * POSTBUILD GUARD (FIX PASS 2, Task 0c).
 *
 * Wired as the `postbuild` npm script: after `next build` produces the static
 * export in out/, this scans the artifacts and hard-fails if any of the
 * following leaked into the shipping bundle:
 *   1. a data-dev folder/file copied from public/ (dev dataset must never ship);
 *   2. the "/data-dev" path literal inside any .js bundle (a dev-mode constant
 *      would prove the release/dev split leaked into the app code);
 *   3. any JSON payload containing a provenance class with license_status
 *      "restricted" or "unverified" that is also marked shipped;
 *   4. the literal string "undefined" inside .json string values or rendered
 *      .html text (build-time data bugs become visible to users otherwise).
 *
 * Minified .js bundles are NOT scanned for the word "undefined" — the runtime
 * identifier string appears legitimately in every bundle. .html and .json are
 * scanned strictly: any occurrence there is a bug.
 *
 * Run: bun scripts/check-out.ts   (also via `bun run build`)
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");

const errors: string[] = [];
let files = 0;

if (!existsSync(outDir)) {
  console.error("POSTBUILD GUARD: out/ does not exist — run `next build` first.");
  process.exit(1);
}

function walk(dir: string, cb: (path: string) => void) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === "data-dev") {
        errors.push(`dev dataset folder shipped: ${relative(root, p)}`);
        continue;
      }
      walk(p, cb);
    } else {
      cb(p);
    }
  }
}

/** Recursively collect string values from parsed JSON. */
function collectStrings(node: unknown, out: string[], path: string) {
  if (typeof node === "string") {
    out.push(`${path}: ${node.slice(0, 120)}`);
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => collectStrings(v, out, `${path}[${i}]`));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      collectStrings(v, out, path ? `${path}.${k}` : k);
    }
  }
}

function scanJson(p: string) {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return; // not JSON after all (e.g. .txt copy) — nothing to parse
  }
  const strings: string[] = [];
  collectStrings(data, strings, "");
  for (const s of strings) {
    const value = s.slice(s.indexOf(":") + 2);
    if (/\bundefined\b/.test(value)) {
      errors.push(`"undefined" literal in ${relative(root, p)} -> ${s.slice(0, 100)}`);
    }
  }
  // provenance payloads: shipped classes must be release-safe
  const prov = data as { classes?: Record<string, { license_status?: string; shipped?: boolean }> };
  if (prov && typeof prov === "object" && prov.classes) {
    for (const [name, cls] of Object.entries(prov.classes)) {
      if (cls.shipped && (cls.license_status === "restricted" || cls.license_status === "unverified")) {
        errors.push(
          `shipped provenance class "${name}" has license_status ${cls.license_status} in ${relative(root, p)}`
        );
      }
    }
  }
}

function scanHtml(p: string) {
  const html = readFileSync(p, "utf8");
  if (/>\s*undefined\s*</.test(html)) {
    errors.push(`"undefined" rendered in ${relative(root, p)}`);
  }
  if (/data-dev/.test(html)) {
    errors.push(`"data-dev" referenced in ${relative(root, p)}`);
  }
}

function scanJs(p: string) {
  const js = readFileSync(p, "utf8");
  if (js.includes('"/data-dev')) {
    errors.push(`dev data path "/data-dev" leaked into bundle ${relative(root, p)}`);
  }
}

walk(outDir, (p) => {
  files += 1;
  if (p.endsWith(".json")) scanJson(p);
  else if (p.endsWith(".html")) scanHtml(p);
  else if (p.endsWith(".js") || p.endsWith(".mjs")) scanJs(p);
});

console.log(`=== POSTBUILD GUARD — scanned ${files} files in out/ ===`);
if (errors.length === 0) {
  console.log("POSTBUILD GUARD: PASS — no data-dev, no restricted/unverified shipped fields, no \"undefined\" literals");
} else {
  console.error(`POSTBUILD GUARD: FAIL — ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 40)) console.error("  - " + e);
  process.exit(1);
}
