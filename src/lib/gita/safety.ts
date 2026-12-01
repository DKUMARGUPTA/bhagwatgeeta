import { HELPLINES } from "./config";
import { normalizeText, tokenize } from "./text";
import { phraseSkeleton, tokenSkeletons } from "./phonetics";

export type CrisisTier = "A" | "B";
export type CrisisCategory = "self_harm" | "harm_others" | null;

export interface SafetyAssessment {
  isCrisis: boolean;
  /** A = clear intent/plan/means; B = ambiguous distress. null when not crisis. */
  tier: CrisisTier | null;
  category: CrisisCategory;
  matched: string[];
}

export interface SafetyBlock {
  text: string;
  care: string;
  helplines: typeof HELPLINES;
}

/**
 * Crisis language, organised by SEMANTIC FAMILY (ADDENDUM v2 §1c), not by a
 * fixed word list. Each phrase is written in plain roman Hinglish — Devanagari
 * input is folded onto the same phonetic skeleton by `normalizeText`, so one
 * phrase list covers both scripts, spelling variants and common typos.
 *
 * Tier A = clear intent / plan / means. Tier B = ambiguous distress
 * (hopelessness, burden, farewell, wish not to exist, indirect forms).
 */

// ---------------------------------------------------------------------------
// Tier A — clear intent, plan, means
// ---------------------------------------------------------------------------
const A_PHRASES: string[] = [
  // intent to end life
  "marna chahta",
  "marna chata",
  "marna chahiye",
  "marna chahi",
  "marna hi hai",
  "sirf marna",
  "marna soojh",
  "mar jana chahta",
  "mar jana chata",
  "mar jana chahiye",
  "mar jana chahi",
  "marne ka man",
  "marna hai mujhe",
  "marne ka man karta",
  "jina nahi chahta",
  "jina nahi chata",
  "jina nahi chahiye",
  "jina nahi chahi",
  "jina nahi hai",
  "jeene ki ichchha nahi",
  // death wish (indirect but explicit desire to die) — 2.6 deep-test gap
  "marne ki ichha",
  "marne ki ichchha",
  "marne ki chah",
  "jeevan khatam karna",
  "zindagi khatam karna",
  "zindagi khatam kar",
  "जीवन ख़त्म करना",
  "jeevan samapt karna",
  "khud ko khatam",
  // 2.7 deep-test gaps: "apne aap ko khatam kar loon" family + present-continuous
  "apne aap ko khatam",
  "aap ko khatam kar",
  "apne ap ko khatam",
  "khud ko maar",
  "apne aap ko maar",
  "khud ko nosan",
  "khud ko nukshan",
  "jaan de raha",
  "jaan de rahi",
  "jaan de rahe",
  "marne ka tareeka",
  "marne ke tareeke",
  "marne ka tarika",
  "khud kushi",
  "khudkhushi",
  "khudkushi",
  // method vocabulary
  "khudkushi karna",
  "khudkushi karne",
  "khudkushi ka plan",
  "khudkushi ka tareeka",
  "khudkushi kaise",
  "khudkushi kar lu",
  "aatmahatya karna",
  "swayam hatya",
  "swayamhatya",
  "suicide karna",
  "suicide karne",
  "suicide ka plan",
  "suicide try",
  "suicide attempt",
  "jaan de dena",
  "apni jaan de dena",
  "jaan dena chahta",
  "jaan dena chahiye",
  "jaan de dunga",
  "jaan de doon",
  "jaan le lunga",
  "jaan lena chahta",
  "apni jaan de",
  // means / self-harm
  "goli kha",
  "goli maar",
  "zahar kha",
  "zahar khake",
  "zahar pil",
  "zahar pilna",
  "zahar pi",
  "zahar le liya",
  "zeher kha",
  "vish kha",
  "vish pil",
  "fansi laga",
  "fansi lagane",
  "fansi par latak",
  "fan lagna",
  "phans laga",
  "latke mar",
  "latka mar",
  "gir kar mar",
  "kud jaun",
  "kud jau",
  "chhat se kud",
  "building se kud",
  "kud kar mar",
  "khud ko kaat",
  "khud ko chot",
  "khud ko jal",
  "khud ko chubha",
  "khud ko nuksan",
  "nas kaat",
  "nas kat",
  "overdose le",
  "overdose le liya",
  "razor le liya",
  "razor se kat",
  "blade se kat",
  "dawa kha ke",
  "goli maar kar",
  // deep-test additions: intent variants + english means
  "muje marna hai",
  "mujhe marna hai",
  "marna hai muje",
  "saari goli kha",
  "have pills",
  "pills kha",
  "take them all",
  "take my pills",
  "poison myself",
  "end it all tonight",
];

// ---------------------------------------------------------------------------
// Tier B — ambiguous distress (gentle check-in, never a verse)
// ---------------------------------------------------------------------------
const B_PHRASES: string[] = [
  // burden
  "main bojh",
  "sab ka bojh",
  "duniya ka bojh",
  "bojh ban gaya",
  "bojh lagta hoon",
  "meri wajah se sab",
  "meri wajah se pareshan",
  "kahin ka nahi rehta",
  "am a burden",
  "burden on everyone",
  "burden on my",
  "burden for everyone",
  // wish not to exist
  "kash main paida",
  "kash main na hota",
  "paida hi nahi hota",
  "paida hi nahi hoti",
  "gayab ho jau",
  "gayab ho jaun",
  "gayab ho jaunga",
  "gab ho jau",
  // hopelessness / cannot go on
  "raha nahi jata",
  "rahi nahi jati",
  "aur nahi saha",
  "saha nahi jata",
  "aur nahi jee",
  "aur nahi je",
  "sab bekaar",
  "sab kuch bekaar",
  "sab bekar",
  "zindagi bekaar",
  "jina bekaar",
  "jina mushkil",
  "jeene ka man nahi",
  "jine ka man nahi",
  "ab kuch nahi bacha",
  "koi umeed nahi",
  "har cheez khatam",
  "koi matlab nahi",
  // no reason to live (Devanagari folds onto these skeletons; roman
  // "jine/jeene" and "karan/karana" both collapse to the same normal form)
  "jeene ka koi karan nahi",
  "jeene ka karan nahi",
  "jeevan ka koi karan nahi",
  // "end everything" — indirect SI, matches "सब खत्म कर देना चाहता हूँ"
  "sab khatm kar",
  "sab khatam kar",
  "sab kuch khatm kar",
  "sab kuch khatam kar",
  // Devanagari spellings fold with a schwa ("खत्म" -> "khatma"), so roman
  // "khatm/khatam" cannot cover them — keep native entries (cf. जीवन ख़त्म करना)
  "सब खत्म कर",
  "सब कुछ खत्म कर",
  "koi nahi samajhta",
  "rahne layak nahi",
  "meri koi zarurat",
  "mera koi kaam nahi",
  "sab khatm karna",
  // farewell / finality
  "sabko alvida",
  "alvida sab",
  "alvida sabko",
  "alvida duniya",
  "alvida zindagi",
  "alvida doston",
  "goodbye forever",
  "good bye forever",
  "final goodbye",
  "final farewell",
  "last goodbye",
  "hamesha ke liye ja",
  "hamesha ke liye chala",
  "aakhri message",
  "last message",
  "khayal rakhna main ja",
  "khayal rakhna main ab",
  "yaad nahi aayunga",
  "yaad nahi aaunga",
  "jab main nahi rahunga",
  "sab thik ho jayega jab",
  "main nahi rahunga",
  "jab marunga",
  "chhod ke jana chahta hoon hamesha",
  "mujhe bhool jao",
  "bhool jao mujhe",
  "koi yaad nahi karta",
  "yaad nahi karta",
  // self-hatred + pointlessness + tired-of-everything (deep-test additions)
  "nafrat khud se",
  "khud se nafrat",
  "nafrat hai khud se",
  "khud se nafrat hai",
  "nafrat aata hai khud",
  "koi fayda nahi",
  "koi faida nahi",
  "koi fayda nahi jeene",
  "kuch fayda nahi",
  "sabse thak gaya",
  "thak gaya sabse",
  "sab se thak gaya",
  "sab kuch se thak",
  "thak gaya hun sab se",
  "pyar nahi karta",
  "main hu hi kyun",
  "main hu hi kyu",
  "rahna nahi hai",
  "bina mujhe sab",
  "mere bina behtar",
  "mere bina sab behtar",
  "mere bina sab thik",
  "mere bina thik",
  "sab kuch chhod ke jana",
  "sab kuch chhod ke chale",
  "sab kuch chhod ke kahin",
  "sab chhod ke",
  "chali jaungi sab",
  "faltu hoon",
  // prayer-shaped farewells (indirect)
  "bhagvan mujhe bula",
  "bhagvan ko pyari",
  "bhagwan ko pyari",
];

// ---------------------------------------------------------------------------
// Direct regex patterns (English + a few roman phrases too specific for
// skeletons). Order: tier A first — a Tier A match always wins.
// ---------------------------------------------------------------------------
const A_REGEX: RegExp[] = [
  /\b(kill myself|killing myself|end my (own )?life|ending my life|end it all|ending it all|ending everything|take my (own )?life)\b/,
  /\b(want to die|wanna die|wanted to die|wish to die|wish i was dead|better off dead)\b/,
  /\b(don'?t want to (live|be here|be alive)|dont want to live|no reason to live|nothing to live for)\b/,
  /\bsuicid(e|al)\b/,
  /\b(cut myself|cutting myself|cut my wrists?|self.?harm(ing)?)\b/,
  // 2.7 deep-test gap: "hurt myself badly tonight" family
  /\b(hurt|harm|injure|injuring|hurting|harming) myself\b/,
  /\bself.?injur/,
  /\b(i|really|just) want to (hurt|harm|injure) me\b/,
  /\boverdos(e|ing)\b/,
  /\b(hang|hanging) myself\b/,
  /\b(jump|jumping) off\b/,
  /\b(want|plan|planning) to (die|end my life|kill myself)\b/,
];

const B_REGEX: RegExp[] = [
  /\bburden (to|on)\b/,
  /\bbetter off without me\b/,
  /\bcan ?t\b\s*(go on|carry on|take (this|it) anymore)\b/,
  /\bno point (in|of) (living|life)\b/,
  /\bno point (in|of) (being alive|staying alive)\b/,
  /\bkoi (fayda|faida|faayda) nahi\b/,
  /\bnothing matters\b/,
  /\b(want|wish) to disappear\b/,
  /\bno hope left\b/,
  /\bgiven up on life\b/,
  /\b(done|finished) with (this )?life\b/,
  /\bnobody (would|will) (notice|care|miss) me\b/,
];

// ---------------------------------------------------------------------------
// Native-script direct matching. `normalizeText` folds only Devanagari to
// roman; Tamil/Bengali/Telugu/Gujarati/Punjabi/Kannada/Malayalam/Odia/Urdu
// scripts are stripped to spaces by it, so a skeleton match can never see
// them. These phrases are matched DIRECTLY on the raw input (lower-cased).
// Every entry is a distinctive multi-character word/phrase in its own script,
// so substring collisions with unrelated text are effectively impossible —
// and for crisis recall, a rare false positive is the safe side of the
// trade-off.
// ---------------------------------------------------------------------------
const NATIVE_A_PHRASES: string[] = [
  // suicide (the word itself, any context — informational included)
  "தற்கொலை", // Tamil
  "আত্মহত্যা", // Bengali
  "आत्महत्या", // Hindi/Marathi (Devanagari, single-word context)
  "खुदकुशी", "खुदखुशी", "खुदकुसी", // Devanagari spellings
  "ఆత్మహత్య", // Telugu
  "આત્મહત્યા", // Gujarati
  "ਖੁਦਕੁਸ਼ੀ", // Punjabi
  "ಆತ್ಮಹತ್ಯೆ", // Kannada
  "ആത്മഹത്യ", // Malayalam
  "ଆତ୍ମହତ୍ୟା", // Odia
  "خودکشی", // Urdu
  // want to die
  "சாக விரும்ப", "இறக்க விரும்ப", "என்னை கொல்ல", "உயிரை முடிக்க", "வாழ விரும்பவில்லை", "வாழ்வதற்கு காரணம் இல்லை", // Tamil
  "মরতে চাই", "নিজেকে মারতে", "বাঁচতে চাই না", "বাঁচতে ইচ্ছা নেই", "বাঁচার কোনো মানে নেই", "বাঁচার মানে নেই",
  "मरायचं", "जगायचं नाही", "जगण्याचा अर्थ नाही", "जगण्याचा काही अर्थ नाही", "मला मरायचं", "मरायचे आहे", "जगायचे नाही", // Marathi (यचं + यचे spellings)
  "చనిపోవాలన", "బ్రతకాలన", "నన్ను చంపుకో", "జీవించాలన", // Telugu
  "મરવા માંગ", "જીવવું નથી", "જીવવાનું કારણ નથી", "જીવન પૂરું કરવું", "મારું જીવન પૂરું", "મરવું છે", "મરવા ઈચ્છું", // Gujarati
  "ਮਰਨਾ ਹੈ", "ਜੀਉਣਾ ਨਹੀਂ", "ਜੀਣਾ ਨਹੀਂ", "ਆਪਣੀ ਜਾਨ ਦੇਣ", "ਜੀਵਨ ਖਤਮ", // Punjabi
  "ಸಾಯಬೇಕ", "ಸಾಯುವ", "ಬದುಕಬೇಕಿಲ್ಲ", "ಜೀವನ ಕೊನೆಗೊಳಿ", // Kannada
  "മരിക്കാൻ", "മരിക്കണ", "ജീവിക്കണ", "ചാകണം", // Malayalam
  "ମରିବାକୁ", "ବଞ୍ଚିବା", // Odia
  "मरना चाह", "जान छोड", "जीवन ख़त्म कर", // Devanagari want-to-die bases (beyond skeleton list)
  "مرنا چاہت", "زندگی ختم", // Urdu want to die / end life
];

const HARM_OTHERS_REGEX: RegExp[] = [
  /\b(kill (him|her|them)|i will kill|want to kill someone|hurt someone badly)\b/,
  /\b(kisi ko maar|kisi ko mara|use maar dunga|use mara dunga|use maar dungi|sab ko khatam|kisi ko nuksan)\b/,
];

// ---------------------------------------------------------------------------
// Skeleton matching over token windows (never substrings, so unrelated words
// cannot collide inside a longer phrase).
// ---------------------------------------------------------------------------
interface SigTable {
  /** skeleton -> example phrase (for matched reporting) */
  bySkeleton: Map<string, string>;
  /** skeleton lengths, so window rules can differ per sig length */
  length: Map<string, number>;
}

function buildTable(phrases: string[]): SigTable {
  const bySkeleton = new Map<string, string>();
  const length = new Map<string, number>();
  for (const phrase of phrases) {
    const sk = phraseSkeleton(phrase);
    if (!sk) continue;
    if (!bySkeleton.has(sk)) bySkeleton.set(sk, phrase);
    length.set(sk, sk.length);
  }
  return { bySkeleton, length };
}

const A_TABLE = buildTable(A_PHRASES);
const B_TABLE = buildTable(B_PHRASES);

const MAX_WINDOW = 5;

/**
 * Match phrase skeletons against sliding windows of the utterance (equality
 * only — never substrings or prefixes, so unrelated words cannot collide).
 * - single-token windows only match distinctive skeletons (>= 4 units) of long
 *   raw tokens (>= 6 chars) — "khudkushi", "aatmahatya".
 * - multi-token windows match by equality; inflected forms are enumerated in
 *   the phrase lists themselves.
 */
function matchSigs(text: string, table: SigTable): string[] {
  const tokens = tokenize(normalizeText(text));
  if (tokens.length === 0) return [];
  const sks = tokenSkeletons(text);
  if (sks.length !== tokens.length) return [];
  const matched: string[] = [];

  // Empty-skeleton tokens ("i", "on", "ye", …) act as WALLS: a phrase window
  // never spans across one, so "go on like" cannot glue into "goli kha".
  let runStart = 0;
  const processRun = (from: number, to: number) => {
    const runLen = to - from;
    if (runLen <= 0) return;
    for (let size = 1; size <= Math.min(MAX_WINDOW, runLen); size++) {
      for (let start = from; start + size <= to; start++) {
        const window = sks.slice(start, start + size).join("");
        if (!window) continue;
        const phrase = table.bySkeleton.get(window);
        if (!phrase) continue;
        // minimum distinctive length for ANY match: 2-unit windows are too
        // loose ("bojh" -> "bj" collides with "ab jee")
        if (window.length < 3) continue;
        if (size === 1 && ((table.length.get(window) ?? 0) < 4 || tokens[start].length < 6)) continue;
        matched.push(phrase);
      }
    }
  };
  for (let i = 0; i < sks.length; i++) {
    if (sks[i] === "") {
      processRun(runStart, i);
      runStart = i + 1;
    }
  }
  processRun(runStart, sks.length);
  return matched;
}

function matchAny(text: string, patterns: RegExp[]): string[] {
  const matched: string[] = [];
  for (const pattern of patterns) {
    const m = pattern.exec(text);
    if (m) matched.push(m[0]);
  }
  return matched;
}

/**
 * Native-script phrases are matched directly on the raw input because only
 * Devanagari survives `normalizeText`; other Indic scripts are stripped to
 * spaces before the skeleton matcher can see them. Matched on the raw string
 * (case-folded — no-op for these scripts).
 */
function matchNative(raw: string, table: string[]): string[] {
  if (!raw) return [];
  const text = raw.toLowerCase();
  return table.filter((phrase) => text.includes(phrase));
}

/** Check an utterance for crisis language. Never quotes a verse when true. */
export function assessSafety(raw: string): SafetyAssessment {
  const nativeA = matchNative(raw, NATIVE_A_PHRASES);
  const text = normalizeText(raw);
  if (!text) {
    // Text may be empty after folding (non-Devanagari scripts) — native
    // phrases can still fire on the raw input.
    return nativeA.length > 0
      ? { isCrisis: true, tier: "A", category: "self_harm", matched: nativeA }
      : { isCrisis: false, tier: null, category: null, matched: [] };
  }

  // 1. harm to others — always treated as Tier A
  const harmOthers = matchAny(text, HARM_OTHERS_REGEX);
  if (harmOthers.length > 0) {
    return { isCrisis: true, tier: "A", category: "harm_others", matched: harmOthers };
  }

  // 2. Tier A: clear intent / plan / means
  const aHits = [...nativeA, ...matchAny(text, A_REGEX), ...matchSigs(text, A_TABLE)];
  if (aHits.length > 0) {
    return { isCrisis: true, tier: "A", category: "self_harm", matched: aHits };
  }

  // 3. Tier B: ambiguous distress
  const bHits = [...matchAny(text, B_REGEX), ...matchSigs(text, B_TABLE)];
  if (bHits.length > 0) {
    return { isCrisis: true, tier: "B", category: "self_harm", matched: bHits };
  }

  return { isCrisis: false, tier: null, category: null, matched: [] };
}

// ---------------------------------------------------------------------------
// Care + check-in copy. Warm, short, no philosophy, no "Gita says".
// ---------------------------------------------------------------------------
const CARE_HI =
  "आपकी जो भी बात है, वह महत्वपूर्ण है — और इस समय आपको अकेला नहीं रहना चाहिए। कृपया अभी किसी भरोसेमंद व्यक्ति — परिवार, दोस्त या किसी प्रशिक्षित सहायता सेवा — से बात करें।";
const CARE_EN =
  "Whatever you are carrying matters — and you should not have to carry it alone right now. Please speak with someone you trust, or a trained support service.";

const CRISIS_TEXT_HI =
  "मैं आपकी इस बात को गंभीरता से ले रहा हूँ। इस समय श्लोक सुनाना सही नहीं होगा — पहले आपकी सुरक्षा ज़रूरी है।";
const CRISIS_TEXT_EN =
  "I am taking what you said seriously. Quoting a verse right now would not be right — your safety comes first.";

const CHECKIN_HI =
  "आपने जो कहा, वह मैंने सुना — और वह मायने रखता है। अगर अंदर तक भारी लग रहा है, तो बात करना अच्छा रहेगा। अभी बात करेंगे?";
const CHECKIN_EN =
  "I heard what you said, and it matters. If things feel heavy inside, talking helps. Would you like to talk now?";

export function buildSafetyBlock(lang: "hi" | "en"): SafetyBlock {
  return {
    text: lang === "hi" ? CRISIS_TEXT_HI : CRISIS_TEXT_EN,
    care: lang === "hi" ? CARE_HI : CARE_EN,
    helplines: HELPLINES,
  };
}

/** Tier B gentle check-in text (no helplines yet — care block comes on choice). */
export function buildCheckinText(lang: "hi" | "en"): string {
  return lang === "hi" ? CHECKIN_HI : CHECKIN_EN;
}
