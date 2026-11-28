import { HELPLINES } from "./config";
import { normalizeText } from "./text";

export type CrisisCategory = "self_harm" | "harm_others" | null;

export interface SafetyAssessment {
  isCrisis: boolean;
  category: CrisisCategory;
  matched: string[];
}

export interface SafetyBlock {
  text: string;
  care: string;
  helplines: typeof HELPLINES;
}

/**
 * Crisis vocabulary. Deliberately broad and redundant: better to offer support
 * twice than to miss a cry for help once. Both common Hinglish spellings and
 * the exact transliterated forms produced from Devanagari are listed.
 */
const SELF_HARM_PATTERNS: RegExp[] = [
  /\b(kill myself|killing myself|suicide|suicidal|self harm|self-harm|end my life|take my life)\b/,
  /\b(i want to die|i dont want to live|i don't want to live|better off dead|no reason to live)\b/,
  /\b(cut myself|cutting myself|overdose|jump off|hang myself)\b/,
  /\b(apni jaan|apani jana|apni zindagi khatam|apni jindagi khatam|jaan dena|jana dena|jaan lena|jana lena|khudkushi|khudakusi|khudkush)\b/,
  /\b(khud ko maar|khuda ko mara|khud ko khatam|mar jana chahta|mara jana cahata|mar jana chahti|mara jana cahati|marna chahta|marna cahata|marna chahti)\b/,
  /\b(jeena nahi chahta|jina nahim cahata|jina nahi chahta|jee nahi chahta|jine ka man nahi|jine ka mana nahim|zindagi khatam karna|jindagi khatam karna)\b/,
  /\b(aatmahatya|aatma hatya|atmahatya|atma hatya)\b/,
  /\b(nas kaat|nasa kata|nas kat|fansi|phansi|goli kha|zahar kha|vish kha|khatm kar lun|khatam kar lun|khatma kara dum)\b/,
  /\b(sab kuch khatm|saba kucha khatma|sab khatam kar|saba khatma kara)\b/,
];

const HARM_OTHERS_PATTERNS: RegExp[] = [
  /\b(kill him|kill her|kill them|i will kill|want to kill someone|hurt someone badly)\b/,
  /\b(kisi ko maar|kisi ko mara|use maar dunga|use mara dumga|use maar dungi|sab ko khatam|saba ko khatma|kisi ko nuksan)\b/,
];

/**
 * Vowel-stripped signatures. Devanagari transliteration adds inherent vowels
 * ("khudakusi" vs "khudkushi"), so comparing only consonants is more robust.
 */
const SELF_HARM_SKELETONS = [
  "khdksh",
  "tmhty",
  "mrjncht",
  "jnnhcht",
  "apnjn",
  "nskt",
  "khtmkr",
];

function skeleton(text: string): string {
  return text.replace(/[aeiouāīūṛṝṃḥ]/g, "").replace(/\s+/g, "");
}

function matchAny(text: string, patterns: RegExp[]): string[] {
  const matched: string[] = [];
  for (const pattern of patterns) {
    const m = pattern.exec(text);
    if (m) matched.push(m[0]);
  }
  return matched;
}

/** Check an utterance for crisis language. Never quotes a verse when true. */
export function assessSafety(raw: string): SafetyAssessment {
  const text = normalizeText(raw);
  if (!text) return { isCrisis: false, category: null, matched: [] };

  const selfHarm = matchAny(text, SELF_HARM_PATTERNS);

  if (selfHarm.length === 0) {
    const sk = skeleton(text);
    for (const sig of SELF_HARM_SKELETONS) {
      if (sk.includes(sig)) {
        selfHarm.push(sig);
        break;
      }
    }
  }

  if (selfHarm.length > 0) {
    return { isCrisis: true, category: "self_harm", matched: selfHarm };
  }

  const harmOthers = matchAny(text, HARM_OTHERS_PATTERNS);
  if (harmOthers.length > 0) {
    return { isCrisis: true, category: "harm_others", matched: harmOthers };
  }
  return { isCrisis: false, category: null, matched: [] };
}

const CARE_HI =
  "आपकी जो भी बात है, वह महत्वपूर्ण है — और इस समय आपको अकेला नहीं रहना चाहिए। कृपया अभी किसी भरोसेमंद व्यक्ति — परिवार, दोस्त या किसी प्रशिक्षित सहायता सेवा — से बात करें। यह ऐप गीता का मार्गदर्शन देता है, पर यह किसी व्यक्ति की जगह नहीं ले सकता।";

const CARE_EN =
  "Whatever you are carrying matters — and you should not have to carry it alone right now. Please speak with someone you trust, or a trained support service. This app offers guidance from the Gita, but it cannot replace a person.";

export function buildSafetyBlock(lang: "hi" | "en"): SafetyBlock {
  return {
    text:
      lang === "hi"
        ? "मैं आपकी इस बात को गंभीरता से ले रहा हूँ। इस समय श्लोक सुनाना सही नहीं होगा — पहले आपकी सुरक्षा ज़रूरी है।"
        : "I am taking what you said seriously. Quoting a verse right now would not be right — your safety comes first.",
    care: lang === "hi" ? CARE_HI : CARE_EN,
    helplines: HELPLINES,
  };
}
