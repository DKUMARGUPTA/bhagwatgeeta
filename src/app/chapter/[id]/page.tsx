import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import fs from "node:fs";
import path from "node:path";
import { APP_NAME, APP_NAME_EN, SITE_URL } from "@/lib/gita/config";

/**
 * Static, indexable chapter pages (SEO): every chapter renders its full verse
 * list server-side from the bundled release data — Sanskrit, transliteration,
 * word meanings and the app-original context / modern-example / action-step
 * blocks. No client JS needed; deep links (?chapter=, ?verse=) open the app.
 */

export const dynamicParams = false;

interface ChapterInfo {
  chapter: number;
  title_hi: string;
  title_en: string;
  total_verses: number;
  summary_hi: string;
  file: string;
  available?: boolean;
}

interface VerseWord {
  w: string;
  m: string;
}

interface Verse {
  id: string;
  chapter: number;
  verse: number;
  speaker?: string;
  sanskrit: string;
  translit?: string;
  translit_iast?: string;
  words?: VerseWord[];
  context?: string | { setting?: string; arjun_state?: string; situation_hi?: string };
  example_hi?: string;
  action_step_hi?: string;
  meta_status?: string;
}

const DATA_DIR = path.join(process.cwd(), "public", "data");

function readIndex(): ChapterInfo[] {
  const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "index.json"), "utf8")) as {
    chapters: ChapterInfo[];
  };
  return raw.chapters.filter((c) => c.available !== false);
}

/** 689 verses ship a plain-string context; 12 curated ones a structured one. */
function contextText(v: Verse): string | null {
  const c = v.context;
  if (!c) return null;
  if (typeof c === "string") return c.trim() || null;
  return (
    [c.setting, c.arjun_state, c.situation_hi]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join("। ") || null
  );
}

function readVerses(chapter: number): Verse[] {
  const file = `ch${String(chapter).padStart(2, "0")}.json`;
  const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8")) as {
    verses: Verse[];
  };
  return raw.verses;
}

const CHAPTERS = readIndex();

export function generateStaticParams() {
  return CHAPTERS.map((c) => ({ id: String(c.chapter) }));
}

function chapterOf(id: string): ChapterInfo | undefined {
  return CHAPTERS.find((c) => String(c.chapter) === id);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ch = chapterOf(id);
  if (!ch) return {};
  const title = `अध्याय ${ch.chapter}: ${ch.title_hi} (${ch.title_en})`;
  const description = ch.summary_hi.length > 158 ? `${ch.summary_hi.slice(0, 155)}…` : ch.summary_hi;
  const url = `${SITE_URL}/chapter/${ch.chapter}/`;
  return {
    title,
    description,
    alternates: { canonical: `/chapter/${ch.chapter}/` },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: `${APP_NAME} · ${APP_NAME_EN}`,
      locale: "hi_IN",
      images: [{ url: "/comics/og-image.webp", width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/comics/og-image.webp"],
    },
  };
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ch = chapterOf(id);
  if (!ch) notFound();
  const verses = readVerses(ch.chapter);
  const prev = CHAPTERS.find((c) => c.chapter === ch.chapter - 1);
  const next = CHAPTERS.find((c) => c.chapter === ch.chapter + 1);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/chapter/${ch.chapter}/#page`,
        url: `${SITE_URL}/chapter/${ch.chapter}/`,
        name: `अध्याय ${ch.chapter}: ${ch.title_hi}`,
        inLanguage: "hi",
        description: ch.summary_hi,
        isPartOf: { "@id": `${SITE_URL}/#website` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: APP_NAME, item: `${SITE_URL}/` },
          {
            "@type": "ListItem",
            position: 2,
            name: `अध्याय ${ch.chapter} — ${ch.title_hi}`,
            item: `${SITE_URL}/chapter/${ch.chapter}/`,
          },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          होम
        </Link>
        <span className="mx-1.5">›</span>
        <span className="text-foreground/80">अध्याय {ch.chapter}</span>
      </nav>

      <header className="mt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-gold">
          {APP_NAME} · श्रीमद्भगवद्गीता
        </p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          अध्याय {ch.chapter} — {ch.title_hi}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {ch.title_en} · {ch.total_verses} श्लोक
        </p>
        <p className="mt-4 leading-7 text-foreground/90">{ch.summary_hi}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href={`/?chapter=${ch.chapter}`}
            className="inline-flex h-11 items-center rounded-full bg-[#a8401f] px-6 text-sm font-semibold text-[#fdf3e3] shadow-lg transition-colors hover:bg-[#c14e26]"
          >
            ऐप में पूरा अध्याय पढ़ें →
          </Link>
          <span className="text-xs text-muted-foreground">
            सरल अर्थ व संदर्भ ऐप द्वारा तैयार · समीक्षा जारी
          </span>
        </div>
      </header>

      <nav aria-label="अध्याय सूची" className="mt-7 flex flex-wrap gap-1.5">
        {CHAPTERS.map((c) => (
          <Link
            key={c.chapter}
            href={`/chapter/${c.chapter}/`}
            aria-current={c.chapter === ch.chapter ? "page" : undefined}
            className={
              c.chapter === ch.chapter
                ? "inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-saffron px-2 text-xs font-semibold text-white"
                : "inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-border px-2 text-xs text-muted-foreground transition-colors hover:border-saffron hover:text-saffron"
            }
          >
            {c.chapter}
          </Link>
        ))}
      </nav>

      <ol className="mt-8 space-y-7">
        {verses.map((v) => (
          <li key={v.id}>
            <article id={`shloka-${v.verse}`} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h2 className="text-base font-semibold tracking-tight">
                श्लोक {v.chapter}.{v.verse}
                {v.speaker ? <span className="ml-2 text-xs font-normal text-muted-foreground">· {v.speaker}</span> : null}
              </h2>
              <p className="shloka-text mt-2.5 whitespace-pre-line text-[1.05rem] leading-8 text-foreground/95">
                {v.sanskrit}
              </p>
              {(v.translit || v.translit_iast) && (
                <p className="mt-2 text-[13px] italic leading-6 text-muted-foreground">
                  {(v.translit || v.translit_iast)!.trim()}
                </p>
              )}
              {Array.isArray(v.words) && v.words.length > 0 && (
                <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
                  मुख्य शब्दार्थ: {v.words.slice(0, 8).map((wd) => `${wd.w} = ${wd.m}`).join(" · ")}
                </p>
              )}
              {contextText(v) && (
                <p className="mt-3 text-[13.5px] leading-6 text-foreground/90">
                  <span className="font-semibold text-saffron">संदर्भ: </span>
                  {contextText(v)}
                </p>
              )}
              {v.example_hi && (
                <p className="mt-2 text-[13.5px] leading-6 text-foreground/90">
                  <span className="font-semibold text-saffron">आज के जीवन में: </span>
                  {v.example_hi}
                </p>
              )}
              {v.action_step_hi && (
                <p className="mt-2 text-[13.5px] leading-6 text-foreground/90">
                  <span className="font-semibold text-saffron">आज का कदम: </span>
                  {v.action_step_hi}
                </p>
              )}
              <Link
                href={`/?verse=${encodeURIComponent(v.id)}`}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-saffron hover:underline"
              >
                ऐप में यह श्लोक देखें →
              </Link>
            </article>
          </li>
        ))}
      </ol>

      <nav aria-label="अध्याय पेजिनेशन" className="mt-9 flex items-center justify-between gap-3 text-sm">
        {prev ? (
          <Link href={`/chapter/${prev.chapter}/`} className="group inline-flex items-center gap-1.5 text-saffron hover:underline">
            ← अध्याय {prev.chapter}: {prev.title_hi}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/chapter/${next.chapter}/`} className="inline-flex items-center gap-1.5 text-right text-saffron hover:underline">
            अध्याय {next.chapter}: {next.title_hi} →
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <p className="mt-8 text-xs leading-5 text-muted-foreground">
        सभी श्लोक गीता प्रेस परंपरा के अनुसार सत्यापित · संदर्भ, आज के उदाहरण व कदम ऐप-निर्मित (समीक्षा जारी)।
        पूरा अनुभव — दृश्य, कथाएँ और सवाल-जवाब —{" "}
        <Link href="/" className="text-saffron hover:underline">
          गीता सारथी ऐप
        </Link>{" "}
        में।
      </p>
    </div>
  );
}
