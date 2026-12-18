import { describe, expect, it } from "vitest";
import { z } from "zod";
import { isTransient, parseStructured, toGeminiSchema } from "@/lib/ai/gemini-client";
import { aiPersonaList } from "@/lib/ai/persona-generator";
import { analysisOutput } from "@/lib/ai/research-analyzer";
import { reportOutput } from "@/lib/ai/report-generator";
import { simulationOutput } from "@/lib/ai/simulation-engine";

const ALLOWED = new Set([
  "type", "format", "title", "description", "enum", "items", "prefixItems", "anyOf", "oneOf", "properties", "additionalProperties", "required", "$defs", "$ref", "propertyOrdering",
]);

function keysDeep(node: unknown, out = new Set<string>(), parentIsProps = false): Set<string> {
  if (Array.isArray(node)) node.forEach((n) => keysDeep(n, out));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (!parentIsProps) out.add(k);
      keysDeep(v, out, !parentIsProps && (k === "properties" || k === "$defs"));
    }
  }
  return out;
}

describe("toGeminiSchema", () => {
  it.each([
    ["persona list", aiPersonaList],
    ["simulation", simulationOutput],
    ["analysis", analysisOutput],
    ["report", reportOutput],
  ])("only emits keywords Gemini supports (%s)", (_, schema) => {
    const keys = keysDeep(toGeminiSchema(schema));
    expect([...keys].filter((k) => !ALLOWED.has(k))).toEqual([]);
  });

  it("drops unsupported keywords such as string length limits", () => {
    const json = toGeminiSchema(z.object({ a: z.string().min(2).max(10) })) as { properties: { a: Record<string, unknown> } };
    expect(json.properties.a).toEqual({ type: "string" });
  });
});

describe("parseStructured", () => {
  const schema = z.object({ n: z.number().int(), label: z.string() });

  it("rejects text that is not JSON without throwing", () => {
    const r = parseStructured("Sure! Here is the JSON: {", schema);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/not valid JSON/);
  });

  it("reports schema violations with their path", () => {
    const r = parseStructured(JSON.stringify({ n: 1.5, label: 3 }), schema);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("n:");
      expect(r.error).toContain("label:");
    }
  });

  it("runs the semantic check after schema validation", () => {
    const r = parseStructured(JSON.stringify({ n: 3, label: "x" }), schema, (v) => (v.n > 2 ? "n too large" : null));
    expect(r).toMatchObject({ ok: false, error: "n too large" });
  });

  it("returns validated data and the raw parsed output", () => {
    const r = parseStructured(JSON.stringify({ n: 2, label: "ok", extra: true }), schema);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toEqual({ n: 2, label: "ok" });
      expect(r.raw).toEqual({ n: 2, label: "ok", extra: true });
    }
  });

  it("rejects simulation output with an invalid confidence value", () => {
    const r = parseStructured(
      JSON.stringify({
        response: "I would try it.",
        reasoning: "Because.",
        relevant_traits: ["Price"],
        concerns: [],
        sentiment: "positive",
        self_reported_confidence: "95%",
        missing_information: null,
      }),
      simulationOutput,
    );
    expect(r.ok).toBe(false);
  });
});

describe("isTransient", () => {
  const named = (name: string, message = "") => Object.assign(new Error(message), { name });
  it("retries network failures, timeouts, rate limits and server errors", () => {
    expect(isTransient(new TypeError("fetch failed"))).toBe(true);
    expect(isTransient(named("TimeoutError"))).toBe(true);
    expect(isTransient(new Error("got status: 429 RESOURCE_EXHAUSTED"))).toBe(true);
    expect(isTransient(new Error("503 The model is overloaded"))).toBe(true);
  });
  it("does not retry bad requests", () => {
    expect(isTransient(new Error("400 INVALID_ARGUMENT: too many states"))).toBe(false);
    expect(isTransient("nope")).toBe(false);
  });
});
