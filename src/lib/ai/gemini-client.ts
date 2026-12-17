import "server-only";
import { GoogleGenAI, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import { config } from "@/lib/config";
import { AiResponseError, AiServiceError, AiUnavailableError } from "@/lib/errors";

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
): { ok: true; data: z.infer<S>; raw: unknown } | { ok: false; error: string; raw: unknown } {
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
  if (semantic) return { ok: false, error: semantic, raw };
  return { ok: true, data: result.data, raw };
}

/**
 * Calls the configured model with a JSON response schema derived from `schema`,
 * validates the result with the same zod schema, and retries once with the
 * validation error fed back. Never returns unvalidated output.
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
  const content = req.prompt.render(req.input);

  let feedback: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = feedback
      ? `${content}\n\nYour previous response was rejected: ${feedback}\nReturn corrected JSON only.`
      : content;
    const timeout = AbortSignal.timeout(req.timeoutMs ?? config.limits.aiCallTimeoutMs);
    const abortSignal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;

    const images = (req.images ?? []).map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } }));
    const response: GenerateContentResponse = await ai.models
      .generateContent({
        model,
        contents: [{ role: "user", parts: [{ text }, ...images] }],
        config: {
          systemInstruction: req.prompt.system,
          responseMimeType: "application/json",
          responseJsonSchema,
          temperature: req.temperature ?? 0.4,
          abortSignal,
        },
      })
      .catch((err: unknown) => {
        if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) throw err;
        throw new AiServiceError(err instanceof Error ? err.message : "Unknown Gemini error");
      });

    const parsed = parseStructured(response.text ?? "", req.schema, req.check);
    if (parsed.ok) return { data: parsed.data, raw: parsed.raw, model, provider, promptVersion };
    feedback = parsed.error;
  }
  throw new AiResponseError(`The model returned an invalid response for ${req.prompt.id}: ${feedback}`);
}
