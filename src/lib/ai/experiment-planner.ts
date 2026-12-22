import "server-only";
import { z } from "zod";
import { EXPERIMENT_TYPE_INFO, type ExperimentType, type ResearchLanguage } from "@/lib/domain";
import { generateStructured } from "./gemini-client";
import { experimentPlanningPrompt } from "./prompts/experiment-planning.v1";

export const experimentPlan = z.object({
  questions: z.array(z.string().min(5).max(500)).min(3).max(8),
  evaluation_criteria: z.array(z.string().min(2).max(200)).min(2).max(6),
  rationale: z.string().max(800).describe("One short paragraph on how these questions test the hypothesis"),
});

export async function suggestExperimentPlan(input: {
  type: ExperimentType;
  objective: string;
  hypothesis: string;
  additional_context: string;
  product: { name: string; description: string; problem_statement: string; target_audience: string; target_market: string };
  language?: ResearchLanguage;
}) {
  const info = EXPERIMENT_TYPE_INFO[input.type];
  return generateStructured({
    prompt: experimentPlanningPrompt,
    language: input.language,
    input: { ...input, type_label: info.label, type_description: info.description },
    schema: experimentPlan,
    temperature: 0.6,
    mock: () => ({
      questions: info.questions.slice(0, 5),
      evaluation_criteria: info.criteria,
      rationale: "Deterministic mock suggestion: these are the built-in templates for this experiment type.",
    }),
  });
}
