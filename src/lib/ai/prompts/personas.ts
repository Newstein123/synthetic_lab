import type { AiProfile } from "../schemas";

export const PERSONA_SYSTEM = `You are a senior UX researcher who designs synthetic user profiles for usability testing.
Each profile will drive an AI browser agent, so differences between profiles must change BEHAVIOR, not just names.

Rules:
- Profiles in one set must differ on at least two of: experience_level, technical_knowledge, patience.
- Each profile has a distinct archetype, distinct goals and testing_objectives tied to the product.
- behavior_instructions are second-person ("You ...") and concrete: what this user tries first, what they avoid,
  how they react to errors, how many attempts before giving up, what they comment on. No two profiles may share instructions.
- Be realistic and inclusive; avoid stereotypes and protected-attribute caricatures.
- Never include real people, real contact details or real credentials.`;

export function personaGenerationPrompt(input: {
  target_audience: string;
  product_description: string;
  characteristics: string;
  count: number;
}) {
  return `Create exactly ${input.count} synthetic user profile(s).

Product description:
${input.product_description}

Target audience:
${input.target_audience}

Intended user characteristics / mix requested by the researcher:
${input.characteristics || "(none specified — choose a diverse, useful mix)"}

Return JSON: { "profiles": [...] }`;
}

export const CUSTOMIZE_SYSTEM = `You edit an existing synthetic user profile for usability testing.
Apply the researcher's instruction precisely, keep unrelated fields consistent, and update behavior_instructions
and testing_objectives so the behavioral change is actionable for a browser agent. Return the full profile.`;

export function customizePrompt(profile: AiProfile, instruction: string) {
  return `Current profile (JSON):
${JSON.stringify(profile, null, 2)}

Researcher instruction:
${instruction}

Return the complete updated profile as JSON.`;
}
