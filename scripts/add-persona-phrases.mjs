/**
 * One-off helper: merges persona-test phrase coverage into the verse JSON.
 * Run: bun run scripts/add-persona-phrases.mjs && bun run scripts/build-content-index.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const PHRASES = {
  "2.47": ["boss ka dabav", "boss pressure deta hai", "office me dabav"],
  "2.62": ["bachche nahi man rahe", "bacche naraz hain", "ghar me sab naraz hain"],
  "2.63": ["bachche nahi man rahe to gussa aa jata hai", "ghar me chidchidapan"],
  "3.35": [
    "uske marks zyada aaye",
    "competitor aage nikal gaya",
    "insta pe sab khush hain",
    "social media pe sab khush dikhte hain",
    "main sirf gharwali hoon",
    "apni pehchan nahi hai",
    "bada decision nahi le pa raha",
    "sab aage nikal gaye main pichhe",
  ],
  "6.5": [
    "doston ne group se nikal diya",
    "apni pehchan nahi hai",
    "koi meri value nahi karta",
    "khud ko akela sambhalna hai",
  ],
  "9.22": [
    "business doob gaya",
    "karza chukana hai",
    "loan ka pressure",
    "paisa doob gaya",
    "paise doob gaye",
    "ghar ki zimmedari",
    "parivar ki zimmedari",
    "sab kuch doob raha hai",
  ],
  "18.66": ["ghar ka bojh", "office ka bojh", "boss ka dabav", "ghar ki zimmedari ka bojh", "sab kuch akela"],
};

for (const [file, byId] of Object.entries({
  "ch02.json": PHRASES,
})) {
  const path = join(dataDir, file);
  const json = JSON.parse(readFileSync(path, "utf8"));
  let changed = 0;
  for (const verse of json.verses) {
    const add = byId[verse.id];
    if (!add) continue;
    const set = new Set(verse.life_situations);
    for (const phrase of add) {
      if (!set.has(phrase)) {
        set.add(phrase);
        changed += 1;
      }
    }
    verse.life_situations = [...set];
  }
  if (changed > 0) writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  console.log(`${file}: +${changed} phrase(s)`);
}

for (const [file, byId] of Object.entries({
  "ch03.json": PHRASES,
  "ch06.json": PHRASES,
  "ch09.json": PHRASES,
  "ch18.json": PHRASES,
})) {
  const path = join(dataDir, file);
  const json = JSON.parse(readFileSync(path, "utf8"));
  let changed = 0;
  for (const verse of json.verses) {
    const add = byId[verse.id];
    if (!add) continue;
    const set = new Set(verse.life_situations);
    for (const phrase of add) {
      if (!set.has(phrase)) {
        set.add(phrase);
        changed += 1;
      }
    }
    verse.life_situations = [...set];
  }
  if (changed > 0) writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  console.log(`${file}: +${changed} phrase(s)`);
}

// "pareshan" family into the overwhelm emotion
const synPath = join(dataDir, "synonyms.json");
const syn = JSON.parse(readFileSync(synPath, "utf8"));
const add = ["pareshan", "pareshan hu", "pareshan hoon", "prsahn", "pareshan feel ho raha hai"];
const set = new Set(syn.emotions.overwhelm.aliases);
for (const a of add) {
  if (!set.has(a)) {
    set.add(a);
    console.log(`synonyms: +pareshan alias "${a}"`);
  }
}
syn.emotions.overwhelm.aliases = [...set];
writeFileSync(synPath, `${JSON.stringify(syn, null, 2)}\n`, "utf8");
