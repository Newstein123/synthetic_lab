import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { ExperimentConfig } from "@/lib/db/types";

export interface AnalysisResponse {
  ref: string;
  persona: string;
  question_position: number;
  response: string;
  concerns: string[];
  sentiment: string | null;
  missing_information: string | null;
  flags: string[];
  stimulus_refs: string[];
}

export interface ResearchAnalysisInput {
  config: ExperimentConfig;
  personas: { name: string; summary: string }[];
  responses: AnalysisResponse[];
  stimuli: { ref: string; caption: string }[];
}

// v2: participants may have been shown screens; findings can name them (S1, S2…).
// v3: observations name and count only the participants whose responses are cited; no percentages;
//     each finding carries verbatim quotes that the app checks against the responses.
export const researchAnalysisPrompt: PromptSpec<ResearchAnalysisInput> = {
  id: "research-analysis",
  version: "v3",
  system: `You analyse simulated research responses from AI-generated synthetic participants.

Every finding must separate three layers:
- observation: what the synthetic participants actually said, paraphrased faithfully, describing ONLY the
  responses the finding cites. Name a participant only if one of their responses is cited. If you state how
  many participants (e.g. "3 of 4 participants"), the number must equal the distinct participants among the
  cited responses. Never use percentages.
- interpretation: what that may indicate, phrased as a hypothesis ("may", "suggests"), never as fact.
- recommendation: what the founder should investigate or do next, preferably validation with real customers.

Strict rules:
- Cite evidence: every finding lists the response refs (e.g. "R3") it is based on. Use only refs that exist.
  Cite every response the observation describes, and never cite a response that does not support the finding.
- quotes: copy 1-6 short excerpts WORD FOR WORD from the cited responses (exact wording, no paraphrase), each
  with its ref. Include at least one quote from every participant named in the observation. The app rejects
  quotes that do not appear verbatim. Write the observation so that each quote supports it.
- Do not invent evidence, quotes, numbers or market facts.
- Do not claim statistical significance or real market validation. Synthetic agreement is not demand.
- Do not claim willingness to pay; describe price perceptions only.
- contradiction findings must cite at least two responses from different participants that disagree.
- gap findings identify research questions the responses could not answer (e.g. missing information).
- If the evidence for a theme is thin (one participant), say so in the observation and mark importance low.
- If participants were shown screens, name the screen (e.g. "S2: Pricing page") in findings about it.
  Reactions to a screen are simulated impressions of a static image, not observed usability behaviour.
- Types: theme, need, pain_point, preference, pricing, objection, opportunity, contradiction, gap.
Return 4-14 findings, most important first. Return JSON only.`,
  render: (i) => `${
    i.config.target
      ? `MODE: USABILITY TEST. Each response is a recorded task attempt by an AI agent role-playing the persona in a real browser on ${i.config.target.url}: outcome, steps, confusion notes and pages visited. Treat outcomes and steps as observed agent behaviour, and confusion notes as the persona's simulated impressions. Each question is a task. Do not generalise agent completion rates to real users.\n\n`
      : ""
  }PRODUCT: ${i.config.project.name}: ${i.config.project.description || "(no description)"}
EXPERIMENT: ${i.config.experiment.name} (${i.config.experiment.type})
OBJECTIVE: ${i.config.experiment.objective || "(not provided)"}
HYPOTHESIS: ${i.config.experiment.hypothesis || "(not provided)"}
EVALUATION CRITERIA: ${i.config.experiment.evaluation_criteria.join("; ") || "(none)"}

${i.stimuli.length ? `SCREENS SHOWN TO PARTICIPANTS\n${i.stimuli.map((s) => `${s.ref}: ${s.caption}`).join("\n")}\n\n` : ""}QUESTIONS
${i.config.questions.map((q) => `Q${q.position + 1}: ${q.text}`).join("\n")}

SYNTHETIC PARTICIPANTS
${i.personas.map((p) => `- ${p.name}: ${p.summary}`).join("\n")}

RESPONSES
${i.responses
  .map(
    (r) =>
      `[${r.ref}] ${r.persona}, Q${r.question_position + 1} (sentiment: ${r.sentiment ?? "n/a"})\n${r.response}${
        r.concerns.length ? `\nConcerns: ${r.concerns.join("; ")}` : ""
      }${r.stimulus_refs.length ? `\nScreens referenced: ${r.stimulus_refs.join(", ")}` : ""}${r.missing_information ? `\nMissing information: ${r.missing_information}` : ""}${
        r.flags.length ? `\nQuality flags: ${r.flags.join(", ")}` : ""
      }`,
  )
  .join("\n\n")}`,
};
