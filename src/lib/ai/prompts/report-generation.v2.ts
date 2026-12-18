import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { ExperimentConfig } from "@/lib/db/types";

export interface ReportFindingInput {
  ref: string;
  type: string;
  title: string;
  observation: string;
  interpretation: string | null;
  recommendation: string | null;
  importance: string;
  participants: number;
}

export interface ReportGenerationInput {
  config: ExperimentConfig;
  findings: ReportFindingInput[];
  stats: { participants: number; questions: number; completed: number; failed: number; flagged: number };
}

// v2: counts must match the participants behind the cited findings; no percentages.
export const reportGenerationPrompt: PromptSpec<ReportGenerationInput> = {
  id: "report-generation",
  version: "v2",
  system: `You write research reports from analysed findings of a SYNTHETIC research simulation.
The participants were AI-generated personas, not real customers.

Rules:
- Use only the findings provided. Every point cites the finding refs (e.g. "F2") it is based on.
- Write cautiously: "synthetic participants suggested", "may indicate". Never present results as verified
  customer evidence, market demand, statistical significance or willingness to pay.
- Never use percentages. If you state how many participants, write "N of M synthetic participants", where
  M is the sample size and N is at most the participant count shown for the findings that point cites.
- The executive summary is 3-5 sentences and must mention that results come from synthetic participants
  and need real-world validation.
- hypothesis_assessment judges only what the synthetic responses suggest about the hypothesis; use
  "insufficient_evidence" when findings do not address it.
- pricing_positioning: return an empty list when no findings relate to pricing or messaging.
- recommended_actions are concrete next steps (interviews, landing-page tests, prototype tests, pricing
  studies) tied to findings.
- validation_plan lists the riskiest assumptions and how to test each with REAL customers: method, who to
  recruit, and what signal would confirm or reject the assumption.
Return JSON only.`,
  render: (i) => `PRODUCT: ${i.config.project.name}: ${i.config.project.description || "(no description)"}
STAGE: ${i.config.project.product_stage}  MARKET: ${i.config.project.target_market || "(not provided)"}
EXPERIMENT: ${i.config.experiment.name} (${i.config.experiment.type})
OBJECTIVE: ${i.config.experiment.objective || "(not provided)"}
HYPOTHESIS: ${i.config.experiment.hypothesis || "(not provided)"}
SAMPLE: ${i.stats.participants} synthetic participants × ${i.stats.questions} questions; ${i.stats.completed} responses completed, ${i.stats.failed} failed, ${i.stats.flagged} flagged for quality.

FINDINGS
${i.findings
  .map(
    (f) =>
      `[${f.ref}] (${f.type}, ${f.importance} importance, ${f.participants} participant${f.participants === 1 ? "" : "s"}) ${f.title}
Observation: ${f.observation}
Interpretation: ${f.interpretation ?? "(none)"}
Recommendation: ${f.recommendation ?? "(none)"}`,
  )
  .join("\n\n")}`,
};
