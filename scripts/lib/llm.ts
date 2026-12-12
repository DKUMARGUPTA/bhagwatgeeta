/**
 * Provider-agnostic LLM adapter (FIX PASS 2, Task 2 + FIX PASS 2.5, Task 2).
 * Script-side only.
 *
 * Three adapters:
 *  1. Generator: OpenAI-compatible HTTP when LLM_BASE_URL + LLM_API_KEY are set
 *     (model via LLM_MODEL), else the z-ai SDK (sandbox default).
 *  2. JUDGE (FIX PASS 2.5): MUST be a different model family than the
 *     generator — configured via JUDGE_BASE_URL + JUDGE_API_KEY (+ JUDGE_MODEL).
 *     When unset, getJudgeLLM() returns null and NO record may pass fidelity
 *     (status needs_review, reason judge_unavailable) — enforced by the
 *     pipeline, not by convention.
 *
 * No API keys are ever printed. Errors surface only their message and status.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMClient {
  name: string;
  chat(messages: ChatMessage[], temperature: number): Promise<string>;
}

export async function getLLM(): Promise<LLMClient> {
  const baseUrl = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;
  if (baseUrl && apiKey) {
    const model = process.env.LLM_MODEL ?? "gpt-4o-mini";
    return {
      name: `openai-compatible:${model}`,
      async chat(messages, temperature) {
        const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({ model, messages, temperature }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}${res.status === 429 ? " rate-limited" : ""}`);
        }
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        return data.choices?.[0]?.message?.content ?? "";
      },
    };
  }

  const { default: ZAI } = await import("z-ai-web-dev-sdk");
  const zai = await ZAI.create();
  return {
    name: "z-ai-sdk",
    async chat(messages, temperature) {
      const completion = await zai.chat.completions.create({
        messages,
        temperature,
        thinking: { type: "disabled" },
      });
      return completion.choices[0]?.message?.content ?? "";
    },
  };
}

/** Judge client — a DIFFERENT model family than the generator. Returns null
 *  when JUDGE_* env vars are unset; the pipeline then refuses to pass any
 *  record through the fidelity gate (needs_review / judge_unavailable). */
export async function getJudgeLLM(): Promise<LLMClient | null> {
  const baseUrl = process.env.JUDGE_BASE_URL;
  const apiKey = process.env.JUDGE_API_KEY;
  if (!baseUrl || !apiKey) return null;
  const model = process.env.JUDGE_MODEL ?? "gpt-4o-mini";
  return {
    name: `judge:${model}`,
    async chat(messages, temperature) {
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages, temperature }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}${res.status === 429 ? " rate-limited" : ""}`);
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return data.choices?.[0]?.message?.content ?? "";
    },
  };
}

/** Call with adaptive 429 backoff. Max attempts is caller-defined. */
export async function chatWithBackoff(
  llm: LLMClient,
  messages: ChatMessage[],
  temperature: number,
  opts: { maxAttempts?: number; onRateLimit?: () => void } = {}
): Promise<string> {
  const maxAttempts = opts.maxAttempts ?? 5;
  let lastErr = "unreachable";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const raw = await llm.chat(messages, temperature);
      if (raw.trim() === "") throw new Error("empty response");
      return raw;
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
      const rateLimited = /429|too many requests/i.test(lastErr);
      if (rateLimited) opts.onRateLimit?.();
      if (attempt === maxAttempts) break;
      const backoff = rateLimited
        ? Math.min(180000, 45000 * 2 ** (attempt - 1))
        : 3000 * attempt;
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
  throw new Error(lastErr);
}

/** Extract the first JSON object/array from a possibly-chatty LLM reply. */
export function extractJson(raw: string): unknown {
  const cleaned = raw.replace(/```(?:json)?/g, "").trim();
  const start = cleaned.search(/[[{]/);
  if (start === -1) throw new Error("no JSON found in reply");
  const opener = cleaned[start];
  const closer = opener === "{" ? "}" : "]";
  const end = cleaned.lastIndexOf(closer);
  if (end <= start) throw new Error("unterminated JSON in reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}
