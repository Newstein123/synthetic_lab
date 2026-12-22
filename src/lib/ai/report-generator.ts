import "server-only";
import { z } from "zod";
import { config } from "@/lib/config";
import { countProblem } from "./claims";
import { generateStructured } from "./gemini-client";
import { reportGenerationPrompt, type ReportGenerationInput } from "./prompts/report-generation.v2";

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
type Point = { text: string; findings: string[] };

/** Sections that state what the synthetic participants said (actions and the validation plan describe future real research). */
const CLAIM_SECTIONS = ["key_findings", "needs_and_pain_points", "concept_evaluation", "pricing_positioning", "contradictions_and_risks", "opportunities"] as const;

const backingOf = (refs: string[], participants: Map<string, number>) => Math.max(0, ...refs.map((r) => participants.get(r) ?? 0));

/**
 * Every cited finding ref must exist. Statements about the synthetic results must not use
 * percentages or statistical language, nor count more participants than the cited findings have.
 */
export function reportRefProblem(output: ReportOutput, known: Set<string>, participants: Map<string, number> = new Map(), total = 0): string | null {
  const lists: Ref[] = [...CLAIM_SECTIONS.flatMap((k) => output[k]), ...output.recommended_actions, ...output.validation_plan];
  for (const item of lists) {
    const unknown = item.findings.filter((r) => !known.has(r));
    if (unknown.length) return `unknown finding refs ${unknown.join(", ")}; use only ${[...known].join(", ")}`;
  }
  if (!total) return null;
  const summary = countProblem(output.executive_summary, total, total);
  if (summary) return `executive_summary ${summary}`;
  const hypothesis = countProblem(output.hypothesis_assessment.explanation, total, total);
  if (hypothesis) return `hypothesis_assessment ${hypothesis}`;
  for (const k of CLAIM_SECTIONS) {
    for (const p of output[k]) {
      const problem = countProblem(p.text, backingOf(p.findings, participants), total);
      if (problem) return `${k} point citing ${p.findings.join(", ")} ${problem}`;
    }
  }
  return null;
}

/** Last resort: drop the points and summary sentences that still overclaim. */
export function removeOverclaims(output: ReportOutput, participants: Map<string, number>, total: number): ReportOutput | null {
  const cleanText = (text: string) =>
    text
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => !countProblem(sentence, total, total))
      .join(" ");
  const keep = (points: Point[]) => points.filter((p) => !countProblem(p.text, backingOf(p.findings, participants), total));
  const repaired: ReportOutput = {
    ...output,
    executive_summary: cleanText(output.executive_summary),
    hypothesis_assessment: { ...output.hypothesis_assessment, explanation: cleanText(output.hypothesis_assessment.explanation) },
    ...Object.fromEntries(CLAIM_SECTIONS.map((k) => [k, keep(output[k])])),
  };
  const parsed = reportOutput.safeParse(repaired);
  return parsed.success ? parsed.data : null;
}

export function generateReport(input: ReportGenerationInput, signal?: AbortSignal) {
  const known = new Set(input.findings.map((f) => f.ref));
  const participants = new Map(input.findings.map((f) => [f.ref, f.participants]));
  return generateStructured({
    prompt: reportGenerationPrompt,
    input,
    language: input.config.project.research_language,
    schema: reportOutput,
    temperature: 0.3,
    signal,
    // Long inputs and outputs; the default per-call limit is sized for single answers.
    timeoutMs: Math.max(config.limits.aiCallTimeoutMs, 180_000),
    check: (v) => reportRefProblem(v, known, participants, input.stats.participants),
    attempts: 3,
    repair: (v) => removeOverclaims(v, participants, input.stats.participants),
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
