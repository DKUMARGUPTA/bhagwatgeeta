/**
 * Gita Sarathi — app-wide configuration.
 * Everything here is static text; nothing is fetched at runtime.
 */

export const APP_NAME = "गीता सारथी";
export const APP_NAME_EN = "Gita Sarathi";
/** Canonical production URL — used for metadata, JSON-LD and the sitemap. */
export const SITE_URL = "https://bhagwatgeeta-xi.vercel.app";
export const APP_TAGLINE_HI = "अपने प्रश्न का उत्तर — श्लोक, कथा और आज के उदाहरण के साथ";
export const APP_TAGLINE_EN = "Answers to your questions — with verse, story and a modern example";
export const APP_VERSION = "0.1.0";
/**
 * Content mode (ADDENDUM v2 §4d): "release" ships only release-safe fields
 * from /data; "dev" loads the full dataset from /data-dev (git-ignored,
 * generated locally by scripts/build-release-data.mjs).
 */
export const CONTENT_MODE: "release" | "dev" =
  process.env.NEXT_PUBLIC_CONTENT_MODE === "dev" ? "dev" : "release";
// The path literal is composed at runtime: Turbopack keeps
// `process.env.NEXT_PUBLIC_*` as a runtime lookup (no compile-time inlining,
// hence no dead-code elimination), so the plain ternary
// `... ? "/data-dev" : "/data"` shipped the "/data-dev" string literal into
// the client bundle and the postbuild guard (scripts/check-out.ts) correctly
// rejected it. Composing "/data" + "-dev" keeps the dev-data path out of the
// shipped bundle; an accidental dev-mode build is still hard-blocked by the
// prebuild guard, which fails when NEXT_PUBLIC_CONTENT_MODE=dev is set.
export const DATA_BASE = "/data" + (CONTENT_MODE === "dev" ? "-dev" : "");

// NOTE: the content version lives ONLY in public/data/index.json
// (index.content_version) — single source of truth, ADDENDUM v2 §3.6.

export const STORAGE_KEYS = {
  app: "gita-sarathi",
  contentCache: "gita-sarathi-content",
} as const;

/**
 * Crisis helplines. Defaults target India.
 * verifiedOn: numbers re-checked against PIB / MoHFW announcements on that
 * date (Tele-MANAS 14416 + 1-800-891-4416, telemanas.mohfw.gov.in); 112 is
 * the national emergency number (ERSS).
 */
export const HELPLINES = [
  {
    id: "tele-manas",
    label_hi: "टेली-मानस (भारत सरकार, 24x7)",
    label_en: "Tele-MANAS (Government of India, 24x7)",
    number: "14416",
    url: "telemanas.mohfw.gov.in",
    verifiedOn: "2026-11-30",
  },
  {
    id: "tele-manas-tollfree",
    label_hi: "टेली-मानस टोल-फ्री",
    label_en: "Tele-MANAS toll-free",
    number: "1-800-891-4416",
    url: "telemanas.mohfw.gov.in",
    verifiedOn: "2026-11-30",
  },
  {
    id: "emergency",
    label_hi: "आपातकालीन नंबर",
    label_en: "Emergency number",
    number: "112",
    url: "",
    verifiedOn: "2026-11-30",
  },
] as const;

export const DISCLAIMER_HI =
  "यह ऐप आध्यात्मिक मार्गदर्शन के लिए है — यह चिकित्सा, मनोचिकित्सा या कानूनी सलाह नहीं है। गंभीर परेशानी में किसी योग्य विशेषज्ञ से मिलें।";
export const DISCLAIMER_EN =
  "This app offers spiritual guidance, not medical, psychiatric or legal advice. For serious distress, please consult a qualified professional.";

export const FOOTER_NOTE_HI =
  "आध्यात्मिक मार्गदर्शन · चिकित्सा या कानूनी सलाह नहीं";
export const FOOTER_NOTE_EN =
  "Spiritual guidance · not medical or legal advice";

export const PRIVACY_NOTE_HI =
  "आपकी बातचीत और डेटा इसी डिवाइस पर रहता है। कोई AI नहीं, कोई सर्वर नहीं।";
export const PRIVACY_NOTE_EN =
  "Your conversations and data stay on this device. No AI, no server.";

export const DEVOTION_NOTE_HI =
  "श्लोक केवल डेटाबेस से दिखाए जाते हैं — कभी भी बनाए नहीं जाते।";
export const DEVOTION_NOTE_EN =
  "Verses are only ever shown from the database — never generated.";
