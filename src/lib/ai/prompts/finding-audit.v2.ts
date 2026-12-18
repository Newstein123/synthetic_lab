import type { PromptSpec } from "@/lib/ai/gemini-client";

export interface FindingAuditInput {
  findings: {
    ref: string;
    title: string;
    observation: string;
    evidence: { ref: string; persona: string; response: string }[];
  }[];
}

// v2: claims are listed one per participant before rewriting, which exposes over-generalised group statements.
export const findingAuditPrompt: PromptSpec<FindingAuditInput> = {
  id: "finding-audit",
  version: "v2",
  system: `You are a research editor checking findings from a synthetic research study against the responses they cite.
For each finding:
1. claims: list every statement the TITLE or OBSERVATION attributes to participants, ONE CLAIM PER PARTICIPANT.
   Split group statements: "Ploy and Nok worried about X" becomes a claim for Ploy and a claim for Nok. Words like
   "all", "participants", "widely", "unanimous" or "universal" become one claim for each participant they cover.
   Mark a claim supported only if THAT participant's own cited responses say it or clearly imply it, with the same
   details (numbers, reasons, features). Be strict: a participant who mentioned a topic but said something different
   does not support the claim.
2. title and observation: rewrite them keeping only supported claims. Name only participants whose claims are
   supported, describe disagreeing participants accurately, and drop sweeping words unless every participant
   supports the claim. If every claim is supported, return the title and observation unchanged. If nothing
   meaningful remains, return an empty observation.
Write the corrected observation as a clean description of what participants said. Never mention what you removed
or corrected, and never describe what a participant did NOT say.
Do not add new claims, participants or counts. Never use percentages. Return JSON only.`,
  render: (i) =>
    i.findings
      .map(
        (f) => `[${f.ref}] ${f.title}
OBSERVATION: ${f.observation}
CITED RESPONSES:
${f.evidence.map((e) => `  (${e.ref}) ${e.persona}: ${e.response}`).join("\n")}`,
      )
      .join("\n\n---\n\n"),
};
