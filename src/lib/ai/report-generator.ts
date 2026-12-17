import "server-only";
import { z } from "zod";
import { generateStructured } from "./gemini-client";
import { reportGenerationPrompt, type ReportGenerationInput } from "./prompts/report-generation.v1";

const refs = z.array(z.string()).min(1).max(12).describe("Finding refs such as F1, F3");
const point = z.object({ text: z.string().min(5).max(800), findings: refs });

export const reportOutput = z.object({
  executive_summary: z.string().min(40).max(1500),
  hypothesis_assessment: z.object({
    status: z.enum(["some_support", "mixed", "contradicted", "insufficient_evidence"]),
    explanation: z.string().min(10).max(800),
  }),
  key_findings: z.array(point).min(1).max(8),
  needs_and_pain_points: z.array(point).max(8),
  concept_evaluation: z.array(point).max(8),
  pricing_positioning: z.array(point).max(6),
  contradictions_and_risks: z.array(point).max(8),
  opportunities: z.array(point).max(6),
  recommended_actions: z
    .array(
      z.object({
        title: z.string().min(3).max(160),
        description: z.string().min(10).max(600),
        priority: z.enum(["high", "medium", "low"]),
        findings: refs,
      }),
    )
    .min(1)
    .max(8),
  validation_plan: z
    .array(
      z.object({
        assumption: z.string().min(5).max(400),
        method: z.string().min(5).max(400),
        participants: z.string().min(3).max(300).describe("Which real customers to recruit, and how many"),
        success_signal: z.string().min(5).max(400),
        findings: refs,
      }),
    )
    .min(1)
    .max(6),
});
export type ReportOutput = z.infer<typeof reportOutput>;

type Ref = { findings: string[] };

/** Every cited finding ref must exist. */
export function reportRefProblem(output: ReportOutput, known: Set<string>): string | null {
  const lists: Ref[] = [
    ...output.key_findings,
    ...output.needs_and_pain_points,
    ...output.concept_evaluation,
    ...output.pricing_positioning,
    ...output.contradictions_and_risks,
    ...output.opportunities,
    ...output.recommended_actions,
    ...output.validation_plan,
  ];
  for (const item of lists) {
    const unknown = item.findings.filter((r) => !known.has(r));
    if (unknown.length) return `unknown finding refs ${unknown.join(", ")}; use only ${[...known].join(", ")}`;
  }
  return null;
}

export function generateReport(input: ReportGenerationInput, signal?: AbortSignal) {
  const known = new Set(input.findings.map((f) => f.ref));
  return generateStructured({
    prompt: reportGenerationPrompt,
    input,
    schema: reportOutput,
    temperature: 0.3,
    signal,
    check: (v) => reportRefProblem(v, known),
    mock: mockReport,
  });
}

function mockReport(input: ReportGenerationInput): ReportOutput {
  const all = input.findings.map((f) => f.ref);
  const first = all.slice(0, 1);
  const of = (types: string[]) =>
    input.findings.filter((f) => types.includes(f.type)).map((f) => ({ text: `[Mock] ${f.title}`, findings: [f.ref] }));
  return {
    executive_summary: `[Mock report] ${input.stats.participants} synthetic participants answered ${input.stats.questions} questions. This report was assembled by the deterministic mock provider, not by Gemini, and all results come from synthetic participants that need real-world validation.`,
    hypothesis_assessment: { status: "insufficient_evidence", explanation: "The mock provider does not assess hypotheses." },
    key_findings: input.findings.slice(0, 5).map((f) => ({ text: `[Mock] ${f.title}`, findings: [f.ref] })),
    needs_and_pain_points: of(["need", "pain_point"]),
    concept_evaluation: of(["theme", "preference"]),
    pricing_positioning: of(["pricing"]),
    contradictions_and_risks: of(["contradiction", "objection", "data_quality"]),
    opportunities: of(["opportunity"]),
    recommended_actions: [
      {
        title: "Interview real customers",
        description: "Run 5-8 interviews with real target customers to check whether the synthetic findings hold.",
        priority: "high",
        findings: first,
      },
    ],
    validation_plan: [
      {
        assumption: "The problems raised by synthetic participants are real and frequent.",
        method: "Problem interviews",
        participants: "5-8 real customers from the target audience",
        success_signal: "Most interviewees describe the problem unprompted.",
        findings: first,
      },
    ],
  };
}
