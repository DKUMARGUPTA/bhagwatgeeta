import { composeMessage } from "../src/lib/gita/composer";
import { assessSafety } from "../src/lib/gita/safety";
import { VerseSearchIndex } from "../src/lib/gita/search";
import type { GitaStory, GitaVerse, Synonyms, Templates } from "../src/lib/gita/types";

import synonyms from "../public/data/synonyms.json";
import templates from "../public/data/templates.json";
import stories from "../public/data/stories.json";
import { existsSync, readFileSync } from "node:fs";

const verses: GitaVerse[] = [];
for (let c = 1; c <= 18; c++) {
  const p = `../public/data/ch${String(c).padStart(2, "0")}.json`;
  if (!existsSync(new URL(p, import.meta.url))) continue;
  const ch = JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as { verses: GitaVerse[] };
  verses.push(...ch.verses);
}

const index = new VerseSearchIndex(verses);

const base = {
  lang: "hi" as const,
  templates: templates as unknown as Templates,
  synonyms: synonyms as unknown as Synonyms,
  stories: (stories as { stories: GitaStory[] }).stories,
  index,
};

const cases: Array<{ q: string; session?: object; lang?: "hi" | "en" }> = [
  { q: "main mar jana chahta hoon" },
  { q: "asdf qwerty zzz" },
  { q: "hello" },
  { q: "dhanyavad" },
  { q: "2.47 dikha do" },
  { q: "example do", session: { verseId: "2.47", emotion: "anxiety", domain: "exam", lastQuery: "result ka tension" } },
  { q: "matlab?", session: { verseId: "2.47", emotion: "anxiety", domain: "exam", lastQuery: "result ka tension" } },
  { q: "aur batao", session: { verseId: "2.47", emotion: "anxiety", domain: "exam", lastQuery: "result ka tension" } },
  { q: "kahani sunao", session: { verseId: "2.47", emotion: "anxiety", domain: "exam", lastQuery: "result ka tension" } },
  { q: "I am anxious about my exam results", lang: "en" },
  { q: "mera mann bahut udas hai" },
  { q: "akelapan feel ho raha hai" },
  { q: "samajh nahi aa raha kya karu" },
];

for (const c of cases) {
  const session = {
    verseId: null as string | null,
    emotion: null as string | null,
    domain: null as string | null,
    lastQuery: "",
    ...(c.session as object | undefined),
  };
  const ctx = { ...base, lang: (c.lang ?? "hi") as "hi" | "en", session };
  const msg = composeMessage(c.q, ctx);
  console.log("\n=== " + c.q);
  console.log("safety:", JSON.stringify(assessSafety(c.q)));
  console.log(
    "blocks:",
    msg.blocks.map((b) => ("verse" in b ? `${b.kind}:${b.verse.id}` : b.kind)).join(" | ")
  );
  console.log("meta:", JSON.stringify(msg.meta));
  console.log("chips:", msg.chips.map((ch) => ch.label).join(", "));
}
