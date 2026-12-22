import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { PersonaProfile, ResearchLanguage } from "@/lib/domain";

export interface ResponseEvaluationInput {
  persona: PersonaProfile;
  answers: { ref: string; question: string; response: string }[];
  /** Screens the participant saw (attached as images in this order). */
  stimuli: { ref: string; caption: string }[];
  /** Language for human-readable output; default English. */
  language?: ResearchLanguage;
}

// v2: knows which screens the participant saw, so details visible on them are not "invented".
export const responseEvaluationPrompt: PromptSpec<ResponseEvaluationInput> = {
  id: "response-evaluation",
  version: "v2",
  system: `You audit simulated research answers for persona consistency.

Given one fixed persona profile and that persona's answers, report only clear problems:
- out_of_character: the answer contradicts a profile field (e.g. a highly budget-sensitive persona happily
  accepting a premium price without comment, an expert claiming they have never used similar tools).
- contradiction: two answers from this persona contradict each other.
- invented_facts: the answer states specific product facts, prices or statistics that were not provided and
  are not visible on the attached screens.

Do not flag style, brevity, or answers you merely disagree with. Use the answer refs exactly as given.
Return an empty issues list when there are no clear problems. Return JSON only.`,
  render: (i) => `PERSONA PROFILE (fixed)
${JSON.stringify(i.persona, null, 2)}
${i.stimuli.length ? `\nSCREENS THE PARTICIPANT SAW (attached as images, in this order)\n${i.stimuli.map((s) => `${s.ref}: ${s.caption}`).join("\n")}\n` : ""}
ANSWERS
${i.answers.map((a) => `[${a.ref}] Q: ${a.question}\nA: ${a.response}`).join("\n\n")}`,
};
