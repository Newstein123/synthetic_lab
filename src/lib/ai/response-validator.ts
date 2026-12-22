import "server-only";
import { z } from "zod";
import type { ResponseFlag } from "@/lib/db/types";
import type { PersonaProfile, ResearchLanguage } from "@/lib/domain";
import { storedText } from "@/lib/research/stored-text";
import { coverage, hasJapanese } from "@/lib/research/text";
import { generateStructured, type InlineImage } from "./gemini-client";
import { responseEvaluationPrompt, type ResponseEvaluationInput } from "./prompts/response-evaluation.v2";
import type { SimulationOutput } from "./simulation-engine";

function profileText(p: PersonaProfile) {
  return [
    p.occupation,
    p.background,
    p.experience_level,
    `${p.technical_knowledge} technical knowledge`,
    `${p.budget_sensitivity} budget sensitivity`,
    ...p.goals,
    ...p.motivations,
    ...p.pain_points,
    ...p.preferences,
    ...p.decision_factors,
    ...p.behavioral_traits,
  ].join(" ");
}

/**
 * Deterministic checks on a single validated simulation output. These never
 * reject the output; they attach flags that the UI and analysis surface.
 */
export function checkResponse(output: SimulationOutput, persona: PersonaProfile, language?: ResearchLanguage): ResponseFlag[] {
  const flags: ResponseFlag[] = [];
  const t = storedText(language);
  const text = profileText(persona);
  const ungrounded = output.relevant_traits.filter((t) => coverage(t, text) < 0.34);
  if (ungrounded.length && ungrounded.length === output.relevant_traits.length) {
    flags.push({
      code: "ungrounded_traits",
      message: t.ungroundedFlag(ungrounded),
    });
  }
  // Japanese has no spaces between words, so count characters instead.
  const response = output.response.trim();
  if (hasJapanese(response) ? response.replace(/\s/g, "").length < 20 : response.split(/\s+/).length < 8) {
    flags.push({ code: "too_short", message: t.tooShortFlag });
  }
  if (output.missing_information) {
    flags.push({ code: "missing_information", message: t.missingInfoFlag(output.missing_information) });
  }
  return flags;
}

export const evaluationOutput = z.object({
  issues: z
    .array(
      z.object({
        ref: z.string(),
        kind: z.enum(["out_of_character", "contradiction", "invented_facts"]),
        explanation: z.string().min(1).max(400),
      }),
    )
    .max(20),
});

/** AI audit of one persona's answers for consistency. Returns flags keyed by answer ref. */
export async function evaluatePersonaAnswers(input: ResponseEvaluationInput, images: InlineImage[] = [], signal?: AbortSignal) {
  const refs = new Set(input.answers.map((a) => a.ref));
  const result = await generateStructured({
    prompt: responseEvaluationPrompt,
    input,
    language: input.language,
    schema: evaluationOutput,
    temperature: 0.1,
    signal,
    images,
    check: (v) => {
      const unknown = v.issues.find((i) => !refs.has(i.ref));
      return unknown ? `unknown answer ref "${unknown.ref}"; use only ${[...refs].join(", ")}` : null;
    },
    mock: () => ({ issues: [] }),
  });
  const flags = new Map<string, ResponseFlag[]>();
  for (const issue of result.data.issues) {
    flags.set(issue.ref, [...(flags.get(issue.ref) ?? []), { code: issue.kind, message: issue.explanation }]);
  }
  return { flags, model: result.model, promptVersion: result.promptVersion };
}
