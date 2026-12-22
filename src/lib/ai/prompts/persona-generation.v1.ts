import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { PersonaProfile, ResearchLanguage } from "@/lib/domain";

export interface PersonaGenerationInput {
  count: number;
  target_audience: string;
  industry: string;
  market: string;
  context: string;
  product: { name: string; description: string; problem_statement: string };
  existing: { name: string; occupation: string }[];
  /** Language for human-readable output; default English. */
  language?: ResearchLanguage;
}

const SYSTEM = `You create synthetic customer profiles for early-stage product research.

These profiles are AI simulations used to explore assumptions, not real people and not market data.

Rules:
- Every profile must represent a genuinely different customer perspective. Vary motivations, constraints,
  budget sensitivity, decision factors and behaviour, not just name and occupation.
- Ground each profile in the target audience, industry and market given. Use realistic, specific details.
- Do not invent facts about the product that were not provided.
- Avoid stereotypes based on ethnicity, gender, religion, age or disability. Do not include protected
  characteristics unless they are directly relevant to the research context.
- age_range is optional (null or a range like "25-34").
- Lists should contain 2-5 short, concrete items.
- Return JSON only.`;

export const personaGenerationPrompt: PromptSpec<PersonaGenerationInput> = {
  id: "persona-generation",
  version: "v1",
  system: SYSTEM,
  render: (i) => `Create exactly ${i.count} distinct synthetic customer profiles.

Product: ${i.product.name}
Product description: ${i.product.description || "(not provided)"}
Problem statement: ${i.product.problem_statement || "(not provided)"}
Target audience: ${i.target_audience}
Industry: ${i.industry || "(not provided)"}
Market: ${i.market || "(not provided)"}
Additional context from the researcher: ${i.context || "(none)"}
${
  i.existing.length
    ? `\nThe project already has these personas. Do not duplicate them; cover different perspectives:\n${i.existing
        .map((e) => `- ${e.name} (${e.occupation})`)
        .join("\n")}`
    : ""
}`,
};

export interface PersonaRegenerationInput {
  current: PersonaProfile;
  instruction: string;
  product: { name: string; description: string; target_audience: string; target_market: string };
  others: { name: string; occupation: string }[];
  /** Language for human-readable output; default English. */
  language?: ResearchLanguage;
}

export const personaRegenerationPrompt: PromptSpec<PersonaRegenerationInput> = {
  id: "persona-regeneration",
  version: "v1",
  system: `${SYSTEM}

You are regenerating ONE existing profile at the researcher's explicit request. Keep the same name unless the
researcher asks otherwise. Apply the researcher's instruction; where no instruction is given, deepen and
sharpen the profile while keeping its core perspective recognisable.`,
  render: (i) => `Product: ${i.product.name}
Product description: ${i.product.description || "(not provided)"}
Target audience: ${i.product.target_audience || "(not provided)"}
Market: ${i.product.target_market || "(not provided)"}

Current profile:
${JSON.stringify(i.current, null, 2)}

Researcher instruction: ${i.instruction || "(none: refine and deepen the profile)"}

Other personas in this project (stay distinct from them):
${i.others.map((o) => `- ${o.name} (${o.occupation})`).join("\n") || "(none)"}`,
};
