import "server-only";
import { GoogleGenAI, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import { outputLanguage } from "@/lib/ai/prompts/language";
import { config } from "@/lib/config";
import type { ResearchLanguage } from "@/lib/domain";
import { AiResponseError, AiServiceError, AiUnavailableError } from "@/lib/errors";
import { recordAiUsage } from "./usage";

export { AiResponseError, AiServiceError, AiUnavailableError };

export const MOCK_MODEL = "mock-deterministic";

let client: GoogleGenAI | null = null;
let clientKey: string | null = null;

function getClient() {
  const key = config.geminiApiKey;
  if (!key) throw new AiUnavailableError();
  if (!client || clientKey !== key) {
    client = new GoogleGenAI({ apiKey: key });
    clientKey = key;
  }
  return client;
}

export function aiStatus() {
  const provider = config.aiProvider;
  return {
    provider,
    configured: provider !== null,
    model: provider === "mock" ? MOCK_MODEL : provider === "gemini" ? config.geminiModel : null,
  };
}

/** Name of the model that will answer the next call. Throws when AI is unavailable. */
export function activeModel() {
  const { provider, model } = aiStatus();
  if (!provider || !model) throw new AiUnavailableError();
  return { provider, model };
}

// Gemini's responseJsonSchema accepts a subset of JSON Schema; drop everything else.
// Array-size and numeric bounds are also dropped: on nested schemas Gemini rejects them
// ("too many states"). The same zod schema still enforces them on the response.
const ALLOWED_KEYS = new Set([
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "anyOf",
  "oneOf",
  "properties",
  "additionalProperties",
  "required",
  "$defs",
  "$ref",
  "propertyOrdering",
]);

export function toGeminiSchema(schema: z.ZodType): unknown {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" });
  const clean = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(clean);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (!ALLOWED_KEYS.has(k)) continue;
      if (k === "properties" || k === "$defs") {
        out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, clean(pv)]));
      } else {
        out[k] = clean(v);
      }
    }
    return out;
  };
  return clean(json);
}

/** A versioned prompt. Bump `version` whenever the wording changes. */
export interface PromptSpec<I> {
  id: string;
  version: string;
  system: string;
  render: (input: I) => string;
}

export interface StructuredRequest<S extends z.ZodType, I> {
  prompt: PromptSpec<I>;
  input: I;
  schema: S;
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Extra semantic validation; return an error message to trigger a corrective retry. */
  check?: (value: z.infer<S>) => string | null;
  /** Model calls before giving up (first try + corrective retries). Default 2. */
  attempts?: number;
  /**
   * Last resort when every attempt is schema-valid but fails `check`: return the value with
   * the offending parts removed (it must then pass `check`), or null to fail.
   */
  repair?: (value: z.infer<S>) => z.infer<S> | null;
  /** Language for the human-readable output (default English). */
  language?: ResearchLanguage;
  /** Images sent after the text, in order (e.g. experiment screenshots referenced as S1, S2…). */
  images?: InlineImage[];
  /**
   * Deterministic output used only when AI_PROVIDER=mock (tests and local
   * development). Results are recorded with model "mock-deterministic".
   */
  mock: (input: I) => z.infer<S>;
}

export interface InlineImage {
  mimeType: string;
  /** Base64-encoded bytes. */
  data: string;
}

export interface StructuredResult<T> {
  data: T;
  /** Set when parts of the output were removed by `repair` because they failed the semantic check. */
  repaired?: string;
  /** Parsed JSON exactly as the model returned it, before zod defaults/transforms. */
  raw: unknown;
  model: string;
  provider: "gemini" | "mock";
  promptVersion: string;
}

/** Turns model text into a validated value, or a message describing what was wrong. */
export function parseStructured<S extends z.ZodType>(
  text: string,
  schema: S,
  check?: (value: z.infer<S>) => string | null,
): { ok: true; data: z.infer<S>; raw: unknown } | { ok: false; error: string; raw: unknown; data?: z.infer<S> } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "it was not valid JSON", raw: text.slice(0, 2000) };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const error = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    return { ok: false, error, raw };
  }
  const semantic = check?.(result.data);
  if (semantic) return { ok: false, error: semantic, raw, data: result.data };
  return { ok: true, data: result.data, raw };
}

/** Network failures, timeouts, rate limits and server errors are worth retrying; bad requests are not. */
export function isTransient(err: unknown) {
  if (!(err instanceof Error)) return false;
  if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  return /fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|network|\b(429|500|502|503|504)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|deadline/i.test(err.message);
}

const TRANSIENT_RETRIES = 2;

/** One model call with its own timeout, retried with backoff on transient failures (never after the caller aborts). */
async function callWithRetry(call: (signal: AbortSignal) => Promise<GenerateContentResponse>, timeoutMs: number, outer?: AbortSignal): Promise<GenerateContentResponse> {
  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = outer ? AbortSignal.any([outer, timeout]) : timeout;
    try {
      return await call(signal);
    } catch (err) {
      if (outer?.aborted) throw err;
      if (attempt < TRANSIENT_RETRIES && isTransient(err)) {
        await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
        continue;
      }
      if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) throw err;
      throw new AiServiceError(err instanceof Error ? err.message : "Unknown Gemini error");
    }
  }
}

/**
 * Calls the configured model with a JSON response schema derived from `schema`,
 * validates the result with the same zod schema, and retries with the validation
 * error fed back. Never returns unvalidated output; output that fails the semantic
 * check is only returned after `repair` has removed the offending parts.
 */
export async function generateStructured<S extends z.ZodType, I>(
  req: StructuredRequest<S, I>,
): Promise<StructuredResult<z.infer<S>>> {
  const { provider, model } = activeModel();
  const promptVersion = `${req.prompt.id}@${req.prompt.version}`;

  if (provider === "mock") {
    // Optional latency so tests can exercise progress, cancellation and resume.
    const delay = Number(process.env.AI_MOCK_DELAY_MS ?? 0);
    if (delay > 0) await new Promise((r) => setTimeout(r, delay));
    const data = req.mock(req.input);
    const parsed = parseStructured(JSON.stringify(data), req.schema, req.check);
    if (!parsed.ok) throw new AiResponseError(`Mock output for ${req.prompt.id} is invalid: ${parsed.error}`);
    return { data: parsed.data, raw: parsed.raw, model, provider, promptVersion };
  }

  const ai = getClient();
  const responseJsonSchema = toGeminiSchema(req.schema);
  const content = req.prompt.render(req.input) + outputLanguage(req.language);

  let feedback: string | null = null;
  let lastValid: z.infer<S> | undefined;
  for (let attempt = 0; attempt < (req.attempts ?? 2); attempt++) {
    const text = feedback
      ? `${content}\n\nYour previous response was rejected: ${feedback}\nReturn corrected JSON only.`
      : content;
    const images = (req.images ?? []).map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } }));
    const response = await callWithRetry(
      (abortSignal) =>
        ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text }, ...images] }],
          config: {
            systemInstruction: req.prompt.system,
            responseMimeType: "application/json",
            responseJsonSchema,
            temperature: req.temperature ?? 0.4,
            abortSignal,
          },
        }),
      req.timeoutMs ?? config.limits.aiCallTimeoutMs,
      req.signal,
    );

    // Thinking tokens are billed as output.
    const usage = response.usageMetadata;
    recordAiUsage(req.prompt.id, model, usage?.promptTokenCount ?? 0, (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0));
    const parsed = parseStructured(response.text ?? "", req.schema, req.check);
    if (parsed.ok) return { data: parsed.data, raw: parsed.raw, model, provider, promptVersion };
    feedback = parsed.error;
    if (parsed.data !== undefined) lastValid = parsed.data;
  }
  if (req.repair && lastValid !== undefined) {
    const repaired = req.repair(lastValid);
    if (repaired && !req.check?.(repaired)) return { data: repaired, raw: lastValid, model, provider, promptVersion, repaired: feedback ?? "semantic check failed" };
  }
  throw new AiResponseError(`The model returned an invalid response for ${req.prompt.id}: ${feedback}`);
}
