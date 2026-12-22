import "server-only";
import { z } from "zod";
import { generateStructured, type InlineImage } from "./gemini-client";
import { simulationPrompt, type SimulationInput } from "./prompts/simulation.v2";

export const simulationOutput = z.object({
  response: z.string().min(1).max(2500),
  reasoning: z.string().min(1).max(1500),
  relevant_traits: z.array(z.string().min(1).max(300)).min(1).max(4),
  concerns: z.array(z.string().min(1).max(300)).max(5),
  sentiment: z.enum(["positive", "neutral", "negative", "mixed"]),
  self_reported_confidence: z.enum(["low", "medium", "high"]),
  missing_information: z.string().max(600).nullable().describe("What information the persona would need but was not given; null if none"),
  stimulus_refs: z.array(z.string()).max(6).describe("Refs of the screens this answer reacts to, e.g. S1; empty if none"),
});
export type SimulationOutput = z.infer<typeof simulationOutput>;

/**
 * One persona answers one question, optionally looking at the experiment's
 * screens (`images`, in the same order as `input.stimuli`). The persona profile
 * is input only; it is never modified.
 */
export function simulateResponse(input: SimulationInput, images: InlineImage[] = [], signal?: AbortSignal) {
  const refs = new Set(input.stimuli.map((s) => s.ref));
  return generateStructured({
    prompt: simulationPrompt,
    input,
    language: input.config.project.research_language,
    schema: simulationOutput,
    temperature: 0.8,
    signal,
    images,
    check: (v) => {
      const unknown = v.stimulus_refs.filter((r) => !refs.has(r));
      return unknown.length ? `stimulus_refs contains unknown screens ${unknown.join(", ")}; use only ${[...refs].join(", ") || "none"}` : null;
    },
    mock: mockResponse,
  });
}

/** Deterministic response built only from the persona's own profile fields. */
function mockResponse({ persona, question, stimuli }: SimulationInput): SimulationOutput {
  const price = /pric|pay|cost|expens|cheap|subscription/i.test(question);
  const sentiment = price
    ? persona.budget_sensitivity === "high"
      ? "negative"
      : persona.budget_sensitivity === "medium"
        ? "mixed"
        : "positive"
    : persona.experience_level === "expert"
      ? "mixed"
      : "neutral";
  const pain = persona.pain_points[0] ?? "keeping things simple";
  const factor = persona.decision_factors[0] ?? "ease of use";
  return {
    response: `[Mock response] As a ${persona.occupation || "participant"}, my main issue is ${pain.toLowerCase()}. When I decide, ${factor.toLowerCase()} matters most to me${
      price ? `, and with ${persona.budget_sensitivity} budget sensitivity I would compare prices carefully` : ""
    }.${stimuli[0] ? ` Looking at ${stimuli[0].ref} (${stimuli[0].caption}), I would check whether it addresses that.` : ""}`,
    reasoning: `Derived from the persona's first pain point and first decision factor (deterministic mock provider).`,
    relevant_traits: [pain, factor],
    concerns: price && persona.budget_sensitivity !== "low" ? ["Ongoing subscription cost"] : persona.pain_points.slice(1, 2),
    sentiment,
    self_reported_confidence: persona.experience_level === "novice" ? "low" : "medium",
    missing_information: price ? "Actual pricing was not provided" : null,
    stimulus_refs: stimuli.slice(0, 1).map((s) => s.ref),
  };
}
