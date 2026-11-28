/**
 * Optional "AI polish" — OFF by default, uses the user's own OpenRouter key
 * stored on-device. Hard rule: only framing text (empathy, example, action
 * step) may be paraphrased. Verse text, references and safety messages are
 * NEVER sent to or altered by the model.
 */

import type { ComposedMessage } from "./composer";

export const AI_MODEL = "openai/gpt-4o-mini";
const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

const POLISHABLE_KINDS = new Set(["empathy", "example", "action", "text"]);

export interface PolishOutcome {
  blocks: ComposedMessage["blocks"];
  polished: boolean;
  error?: string;
}

async function paraphrase(text: string, key: string, lang: "hi" | "en", signal: AbortSignal): Promise<string> {
  const system =
    lang === "hi"
      ? "तुम एक संपादक हो। दिए गए हिन्दी वाक्य का भाव वही रखते हुए उसे सरल, सम्मानजनक और छोटे रूप में फिर से लिखो। नया अर्थ मत जोड़ो, सलाह मत बदलो, अंग्रेज़ी मत लिखो। केवल पुनर्लिखित वाक्य लौटाओ।"
      : "You are an editor. Rewrite the given sentence in simpler, respectful language while keeping the exact same meaning. Do not add new advice. Return only the rewritten sentence.";

  const response = await fetch(ENDPOINT, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Title": "Gita Sarathi",
    },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 220,
      temperature: 0.6,
      messages: [
        { role: "system", content: system },
        { role: "user", content: text },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenRouter ${response.status}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("empty response");
  return content;
}

/** Paraphrase the polishable framing blocks of a composed answer. */
export async function polishAnswer(
  blocks: ComposedMessage["blocks"],
  options: { key: string; lang: "hi" | "en"; timeoutMs?: number }
): Promise<PolishOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const next = [...blocks];
    let touched = 0;
    for (let i = 0; i < next.length; i++) {
      const block = next[i];
      if (!POLISHABLE_KINDS.has(block.kind) || !("text" in block) || block.text.length < 12) continue;
      try {
        const rewritten = await paraphrase(block.text, options.key, options.lang, controller.signal);
        if (rewritten && rewritten.length > 4) {
          next[i] = { ...block, text: rewritten } as typeof block;
          touched += 1;
        }
      } catch {
        /* keep the original block for this item */
      }
    }
    clearTimeout(timer);
    return { blocks: next, polished: touched > 0 };
  } catch (err) {
    clearTimeout(timer);
    return {
      blocks,
      polished: false,
      error: err instanceof Error ? err.message : "polish failed",
    };
  }
}
