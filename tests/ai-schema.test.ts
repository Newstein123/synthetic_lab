import { describe, expect, it } from "vitest";
import { toGeminiSchema } from "@/lib/ai/gemini";
import { distinctnessProblem } from "@/lib/ai/persona-service";
import { aiProfile, aiProfileList } from "@/lib/ai/schemas";

const ALLOWED = new Set(["type", "format", "title", "description", "enum", "items", "prefixItems", "minItems", "maxItems", "minimum", "maximum", "anyOf", "oneOf", "properties", "additionalProperties", "required", "$defs", "$ref", "propertyOrdering"]);

function keys(node: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((n) => keys(n, out));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (k === "properties") Object.values(v as object).forEach((n) => keys(n, out));
      else {
        out.add(k);
        keys(v, out);
      }
    }
  }
  return out;
}

describe("toGeminiSchema", () => {
  it("only emits keywords Gemini supports", () => {
    const schema = toGeminiSchema(aiProfileList);
    for (const k of keys(schema)) expect(ALLOWED.has(k), `unexpected keyword ${k}`).toBe(true);
    expect(schema).toMatchObject({ type: "object", required: ["profiles"] });
  });
});

const base = aiProfile.parse({
  name: "A",
  archetype: "Novice",
  background: "Twenty-something designer who just started freelancing.",
  experience_level: "novice",
  technical_knowledge: "low",
  patience: "medium",
  goals: ["a", "b"],
  motivations: ["a", "b"],
  preferences: ["a", "b"],
  behavioral_traits: ["a", "b", "c"],
  testing_objectives: ["a"],
  behavior_instructions: "You read every label carefully, avoid icon-only buttons, and give up after two failed attempts at the same form.",
});

describe("distinctnessProblem", () => {
  it("rejects profiles that only differ by name", () => {
    expect(distinctnessProblem([base, { ...base, name: "B", archetype: "Other" }])).toMatch(/too similar|identical/);
  });
  it("accepts behaviorally distinct profiles", () => {
    const expert = {
      ...base,
      name: "B",
      archetype: "Power user",
      experience_level: "expert" as const,
      patience: "low" as const,
      behavior_instructions:
        "Move fast using keyboard shortcuts, expect standard navigation conventions, skim headings and abandon any flow needing more than three extra steps.",
    };
    expect(distinctnessProblem([base, expert])).toBeNull();
  });
});
