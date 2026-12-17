import type { PromptSpec } from "@/lib/ai/gemini-client";

export interface ExperimentPlanningInput {
  type_label: string;
  type_description: string;
  objective: string;
  hypothesis: string;
  additional_context: string;
  product: { name: string; description: string; problem_statement: string; target_audience: string; target_market: string };
}

export const experimentPlanningPrompt: PromptSpec<ExperimentPlanningInput> = {
  id: "experiment-planning",
  version: "v1",
  system: `You are a senior product researcher who designs customer interview guides.

Write open-ended, non-leading research questions that a customer can answer from their own experience.
- Do not ask hypothetical yes/no questions such as "Would you use X?".
- Ask about past behaviour, current workarounds, decision criteria and reactions to concrete stimuli.
- Do not assume the hypothesis is true; questions should be able to disprove it.
- Only reference product details that were provided.
- Evaluation criteria are the dimensions the researcher will use to judge the results.
Return JSON only.`,
  render: (i) => `Experiment type: ${i.type_label}: ${i.type_description}

Product: ${i.product.name}
Description: ${i.product.description || "(not provided)"}
Problem statement: ${i.product.problem_statement || "(not provided)"}
Target audience: ${i.product.target_audience || "(not provided)"}
Market: ${i.product.target_market || "(not provided)"}

Research objective: ${i.objective || "(not provided)"}
Hypothesis: ${i.hypothesis || "(not provided)"}
Additional context / stimuli: ${i.additional_context || "(none)"}

Suggest 4-7 research questions and 3-5 evaluation criteria.`,
};
