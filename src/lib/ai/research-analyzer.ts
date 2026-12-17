import "server-only";
import { z } from "zod";
import { generateStructured } from "./gemini-client";
import { researchAnalysisPrompt, type ResearchAnalysisInput } from "./prompts/research-analysis.v2";

export const AI_FINDING_TYPES = [
  "theme",
  "need",
  "pain_point",
  "preference",
  "pricing",
  "objection",
  "opportunity",
  "contradiction",
  "gap",
] as const;

export const analysisOutput = z.object({
  findings: z
    .array(
      z.object({
        type: z.enum(AI_FINDING_TYPES),
        title: z.string().min(3).max(160),
        observation: z.string().min(10).max(1200),
        interpretation: z.string().min(10).max(1200),
        recommendation: z.string().min(10).max(800),
        importance: z.enum(["high", "medium", "low"]),
        evidence: z.array(z.string()).min(1).max(30).describe("Response refs such as R1, R4"),
      }),
    )
    .min(1)
    .max(16),
});
export type AnalysisOutput = z.infer<typeof analysisOutput>;

/** Problems with evidence references, or null. Used for the corrective retry and in tests. */
export function evidenceProblem(output: AnalysisOutput, input: ResearchAnalysisInput): string | null {
  const byRef = new Map(input.responses.map((r) => [r.ref, r]));
  for (const f of output.findings) {
    const unknown = f.evidence.filter((ref) => !byRef.has(ref));
    if (unknown.length) return `finding "${f.title}" cites unknown refs ${unknown.join(", ")}; use only existing refs`;
    if (f.type === "contradiction") {
      const personas = new Set(f.evidence.map((ref) => byRef.get(ref)!.persona));
      if (personas.size < 2) return `contradiction "${f.title}" must cite responses from at least two different participants`;
    }
  }
  return null;
}

export function analyzeResponses(input: ResearchAnalysisInput, signal?: AbortSignal) {
  return generateStructured({
    prompt: researchAnalysisPrompt,
    input,
    schema: analysisOutput,
    temperature: 0.3,
    signal,
    check: (v) => evidenceProblem(v, input),
    mock: mockAnalysis,
  });
}

/** Deterministic grouping used only by the mock provider. */
function mockAnalysis(input: ResearchAnalysisInput): AnalysisOutput {
  const findings: AnalysisOutput["findings"] = [];
  for (const q of input.config.questions) {
    const rs = input.responses.filter((r) => r.question_position === q.position);
    if (!rs.length) continue;
    const counts = new Map<string, number>();
    for (const r of rs) counts.set(r.sentiment ?? "n/a", (counts.get(r.sentiment ?? "n/a") ?? 0) + 1);
    findings.push({
      type: "theme",
      title: `Q${q.position + 1}: ${q.text.slice(0, 80)}`,
      observation: `[Mock analysis] ${rs.length} participants answered. Sentiment: ${[...counts].map(([k, v]) => `${v} ${k}`).join(", ")}.`,
      interpretation: "Deterministic mock grouping by question; not an AI interpretation.",
      recommendation: "Re-run with Gemini configured to get a real analysis, then validate with real customers.",
      importance: "medium",
      evidence: rs.map((r) => r.ref),
    });
    const positive = rs.filter((r) => r.sentiment === "positive");
    const negative = rs.filter((r) => r.sentiment === "negative");
    if (positive.length && negative.length && positive[0].persona !== negative[0].persona) {
      findings.push({
        type: "contradiction",
        title: `Participants disagree on Q${q.position + 1}`,
        observation: `[Mock analysis] ${positive[0].persona} was positive while ${negative[0].persona} was negative.`,
        interpretation: "Different segments may react differently to this topic.",
        recommendation: "Interview real customers from both segments about this question.",
        importance: "high",
        evidence: [positive[0].ref, negative[0].ref],
      });
    }
  }
  const concerned = input.responses.filter((r) => r.concerns.length);
  if (concerned.length) {
    findings.push({
      type: "pain_point",
      title: "Concerns raised by participants",
      observation: `[Mock analysis] ${new Set(concerned.map((r) => r.persona)).size} participants raised concerns, e.g. "${concerned[0].concerns[0]}".`,
      interpretation: "These concerns may be adoption barriers.",
      recommendation: "Check whether real customers raise the same concerns unprompted.",
      importance: "medium",
      evidence: concerned.slice(0, 10).map((r) => r.ref),
    });
  }
  return { findings };
}
