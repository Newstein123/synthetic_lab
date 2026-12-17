import { GoogleGenAI, type Part } from "@google/genai";
import { z } from "zod";
import { config } from "@/lib/config";

/** Thrown when GEMINI_API_KEY is missing; API routes map it to 503 + demo-mode messaging. */
export class AiUnavailableError extends Error {
  constructor() {
    super("Gemini is not configured. Set GEMINI_API_KEY on the server to enable AI features.");
  }
}

export class AiResponseError extends Error {}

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

export function isAiConfigured() {
  return Boolean(config.geminiApiKey);
}

// Gemini's responseJsonSchema accepts a subset of JSON Schema; drop everything else.
const ALLOWED_KEYS = new Set([
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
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

export interface StructuredRequest<S extends z.ZodType> {
  /** Short label for logs. */
  task: string;
  system: string;
  /** User content: text, or text + inline images. */
  content: string | Part[];
  schema: S;
  temperature?: number;
  /** Disable extended thinking for latency-sensitive calls (planner). */
  fast?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Extra semantic validation; return an error message to trigger one corrective retry. */
  check?: (value: z.infer<S>) => string | null;
}

/**
 * Calls Gemini with a JSON response schema derived from `schema` and validates
 * the result with the same zod schema. One corrective retry on invalid output.
 */
export async function generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<z.infer<S>> {
  const ai = getClient();
  const model = config.geminiModel;
  const responseJsonSchema = toGeminiSchema(req.schema);
  const baseParts: Part[] = typeof req.content === "string" ? [{ text: req.content }] : req.content;

  let feedback: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const parts = feedback
      ? [...baseParts, { text: `\n\nYour previous response was rejected: ${feedback}\nReturn corrected JSON only.` }]
      : baseParts;
    const timeout = AbortSignal.timeout(req.timeoutMs ?? 60_000);
    const abortSignal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: req.system,
        responseMimeType: "application/json",
        responseJsonSchema,
        temperature: req.temperature ?? 0.4,
        abortSignal,
        ...(req.fast && /2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    });

    const text = response.text ?? "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      feedback = "it was not valid JSON";
      continue;
    }
    const result = req.schema.safeParse(parsed);
    if (!result.success) {
      feedback = result.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
        .join("; ");
      continue;
    }
    const semantic = req.check?.(result.data);
    if (semantic) {
      feedback = semantic;
      continue;
    }
    return result.data;
  }
  throw new AiResponseError(`Gemini returned an invalid response for ${req.task}: ${feedback}`);
}
