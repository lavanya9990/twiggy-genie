// Which AI model Genie talks to, with a fallback for free-tier rate limits.
//
// Groq's free plan gives each model its own small daily and per-minute limit.
// So we keep a list of models. If one answers "429 Too Many Requests", we remember
// to rest it for as long as Groq asks (the retry-after header) and try the next one.
// If all are resting for only a few seconds, we wait instead of failing.
// If a model writes a broken tool call (Groq answers 400 "tool_use_failed"), we also
// try the next model.
import { wrapLanguageModel, simulateStreamingMiddleware, APICallError, type LanguageModelMiddleware } from "ai";
import { createGroq } from "@ai-sdk/groq";

export const MODEL_IDS = (process.env.GROQ_MODELS ?? "openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b")
  .split(",").map((s) => s.trim()).filter(Boolean);

const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
const models = MODEL_IDS.map((id) => ({ id, model: groq(id) }));

// model id -> time (ms) until which we should not use it
const restingUntil = new Map<string, number>();

function isRateLimit(e: unknown): e is APICallError {
  return APICallError.isInstance(e) && e.statusCode === 429;
}

function isBadToolCall(e: unknown): boolean {
  return APICallError.isInstance(e) && e.statusCode === 400 &&
    /tool_use_failed|tool call/i.test(`${e.responseBody ?? ""} ${e.message}`);
}

// Per-minute limits refill within seconds, so when every model is resting for a
// short time we wait for the first one to come back instead of failing.
const WAIT_BUDGET_MS = 20_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withFallback<T>(call: (m: (typeof models)[number]["model"]) => PromiseLike<T>): Promise<T> {
  const start = Date.now();
  const brokeToolCall = new Set<string>(); // models that wrote a broken tool call this time
  let lastError: unknown = new Error("No model available");
  for (;;) {
    const now = Date.now();
    const ready = models.filter((m) => !brokeToolCall.has(m.id) && (restingUntil.get(m.id) ?? 0) <= now);
    for (const { id, model } of ready) {
      try {
        return await call(model);
      } catch (e) {
        lastError = e;
        if (isBadToolCall(e)) {
          console.warn(`[llm] ${id} wrote a broken tool call, trying the next model`);
          brokeToolCall.add(id);
          continue;
        }
        if (!isRateLimit(e)) throw e; // a real error: don't hide it
        const seconds = Number(e.responseHeaders?.["retry-after"] ?? "30");
        restingUntil.set(id, Date.now() + (Number.isFinite(seconds) ? seconds : 30) * 1000);
        console.warn(`[llm] ${id} is rate-limited for ${seconds}s, trying the next model`);
      }
    }
    // Nobody could answer. Wait for the first resting model, if it's back soon enough.
    const waits = models.filter((m) => !brokeToolCall.has(m.id))
      .map((m) => (restingUntil.get(m.id) ?? 0) - Date.now());
    if (waits.length === 0) throw lastError;
    const wait = Math.max(Math.min(...waits), 500);
    if (Date.now() + wait - start > WAIT_BUDGET_MS) throw lastError; // e.g. a daily limit
    console.warn(`[llm] all models busy, waiting ${Math.ceil(wait / 1000)}s`);
    await sleep(wait);
  }
}

const fallbackMiddleware: LanguageModelMiddleware = {
  specificationVersion: "v4",
  wrapGenerate: ({ params }) => withFallback((m) => m.doGenerate(params)),
  wrapStream: ({ params }) => withFallback((m) => m.doStream(params)),
};

// We ask Groq for each step as one complete answer (not streamed), so a broken
// answer is caught here before the user sees it. simulateStreamingMiddleware then
// streams that answer to the browser.
export const model = () => wrapLanguageModel({
  model: wrapLanguageModel({ model: models[0].model, middleware: fallbackMiddleware }),
  middleware: simulateStreamingMiddleware(),
});
