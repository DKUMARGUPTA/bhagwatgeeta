/**
 * Gita Sarathi — app-wide configuration.
 * Everything here is static text; nothing is fetched at runtime.
 */

export const APP_NAME = "गीता सारथी";
export const APP_NAME_EN = "Gita Sarathi";
export const APP_TAGLINE_HI = "अपने प्रश्न का उत्तर — श्लोक, कथा और आज के उदाहरण के साथ";
export const APP_TAGLINE_EN = "Answers to your questions — with verse, story and a modern example";
export const APP_VERSION = "0.1.0";
export const DATA_BASE = "/data";

// NOTE: the content version lives ONLY in public/data/index.json
// (index.content_version) — single source of truth, ADDENDUM v2 §3.6.

export const STORAGE_KEYS = {
  app: "gita-sarathi",
  contentCache: "gita-sarathi-content",
} as const;

/**
 * Crisis helplines. Defaults target India.
 * "verify before release" — confirm numbers and operating hours with the provider.
 */
export const HELPLINES = [
  {
    id: "tele-manas",
    label_hi: "टेली-मानस (भारत सरकार, 24x7)",
    label_en: "Tele-MANAS (Government of India, 24x7)",
    number: "14416",
    url: "telemanas.mohfw.gov.in",
    note: "verify before release",
  },
  {
    id: "tele-manas-tollfree",
    label_hi: "टेली-मानस टोल-फ्री",
    label_en: "Tele-MANAS toll-free",
    number: "1-800-891-4416",
    url: "telemanas.mohfw.gov.in",
    note: "verify before release",
  },
  {
    id: "emergency",
    label_hi: "आपातकालीन नंबर",
    label_en: "Emergency number",
    number: "112",
    url: "",
    note: "verify before release",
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
