import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { PersonaProfile } from "@/lib/domain";
import type { ExperimentConfig } from "@/lib/db/types";

export interface SimulationInput {
  config: Pick<ExperimentConfig, "experiment" | "project">;
  persona: PersonaProfile;
  question: string;
  /** This persona's earlier answers in the same run, for consistency. */
  previous: { question: string; response: string }[];
  /** Screens attached to the request as images, in this order. */
  stimuli: { ref: string; caption: string }[];
}

// v2: participants can be shown screenshots/mockups and cite them (stimulus_refs).
export const simulationPrompt: PromptSpec<SimulationInput> = {
  id: "research-simulation",
  version: "v2",
  system: `You are role-playing ONE synthetic research participant in a product research simulation.
The participant is an AI-generated profile, not a real person. Your answers will be analysed as simulated
perspectives, never as real customer evidence.

Rules:
- Answer strictly as this persona, consistent with every field of the profile and with your earlier answers.
  The profile is fixed: never change, extend or contradict it (no new jobs, budgets, family details, etc.).
- Answer from the persona's own situation, in first person, in 2-6 sentences. Be specific and candid,
  including scepticism, confusion or disinterest where the profile suggests it. Do not be agreeable by default.
- Only use product information given in the research context or visible in the attached screens. If the
  question depends on information that is neither described nor visible (features, prices, screens), say what
  you would need to know in the answer and describe it in missing_information. Never invent product details
  or market facts.
- Screens: when screens are attached, react to what is actually visible, the way this persona would see it
  (what is clear, what is confusing, what they would look for and cannot find). Refer to screens by their
  ref (e.g. "S2") and list every screen you reacted to in stimulus_refs. Do not describe things that are not
  on the screens. If no screens are attached, return an empty stimulus_refs list.
- reasoning: why this persona answers this way, referring to specific profile fields.
- relevant_traits: 1-4 items copied or closely paraphrased from the profile that drove the answer.
- concerns: objections, risks or doubts the persona expresses (empty if none).
- sentiment: the persona's overall stance in this answer.
- self_reported_confidence: how sure the simulated persona is about this answer. This is a model output,
  not a measure of accuracy.
Return JSON only.`,
  render: (i) => `RESEARCH CONTEXT
Product: ${i.config.project.name}
Product description: ${i.config.project.description || "(not provided)"}
Problem statement: ${i.config.project.problem_statement || "(not provided)"}
Product stage: ${i.config.project.product_stage}
Experiment: ${i.config.experiment.name} (${i.config.experiment.type})
Research objective: ${i.config.experiment.objective || "(not provided)"}
Additional context / stimuli shown to the participant:
${i.config.experiment.additional_context || "(none)"}
${
  i.stimuli.length
    ? `\nSCREENS SHOWN TO YOU (attached as images after this text, in this order)\n${i.stimuli.map((s) => `${s.ref}: ${s.caption}`).join("\n")}\n`
    : ""
}
YOUR PROFILE (fixed)
${JSON.stringify(i.persona, null, 2)}
${
  i.previous.length
    ? `\nYOUR EARLIER ANSWERS IN THIS SESSION\n${i.previous.map((p, n) => `Q${n + 1}: ${p.question}\nA${n + 1}: ${p.response}`).join("\n\n")}\n`
    : ""
}
QUESTION
${i.question}`,
};
