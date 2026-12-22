import "server-only";
import { z } from "zod";
import { config } from "@/lib/config";
import { countProblem, mentionedNames } from "./claims";
import { generateStructured } from "./gemini-client";
import { findingAuditPrompt } from "./prompts/finding-audit.v2";
import { researchAnalysisPrompt, type ResearchAnalysisInput } from "./prompts/research-analysis.v3";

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
        quotes: z
          .array(z.object({ ref: z.string(), quote: z.string().min(1).max(300) }))
          .min(1)
          .max(12)
          .describe("Verbatim excerpts from the cited responses that support the observation, one or more per named participant"),
      }),
    )
    .min(1)
    .max(16),
});
export type AnalysisOutput = z.infer<typeof analysisOutput>;

/** Lowercase, collapse whitespace and unify quote/dash characters so verbatim checks ignore formatting. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201b`]/g, "'")
    .replace(/[\u201c\u201d\u201f]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when the quote (possibly elided with "...") appears verbatim in the source text. */
export function quoteAppears(quote: string, source: string) {
  const haystack = normalize(source);
  const parts = normalize(quote)
    .replace(/^["'「『]|["'」』]$/g, "")
    .split(/\.\.\.|\u2026/)
    .map((p) => p.trim().replace(/^[\s.,;:'"-]+|[\s.,;:'"-]+$/g, ""))
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => haystack.includes(p));
}

type Finding = AnalysisOutput["findings"][number];

/** Problems with one finding's grounding in its cited responses, or null. */
function findingProblem(f: Finding, input: ResearchAnalysisInput, byRef: Map<string, ResearchAnalysisInput["responses"][number]>, allNames: string[], total: number): string | null {
  const unknown = f.evidence.filter((ref) => !byRef.has(ref));
  if (unknown.length) return `finding "${f.title}" cites unknown refs ${unknown.join(", ")}; use only existing refs`;
  const cited = new Set(f.evidence.map((ref) => byRef.get(ref)!.persona));
  if (f.type === "contradiction" && cited.size < 2) return `contradiction "${f.title}" must cite responses from at least two different participants`;
  // Quotes anchor the observation in what was actually said.
  for (const q of f.quotes) {
    const r = byRef.get(q.ref);
    if (!r || !f.evidence.includes(q.ref)) return `finding "${f.title}" quotes ${q.ref}, which is not in its evidence list`;
    if (!quoteAppears(q.quote, `${r.response} ${r.concerns.join(" ")}`)) return `finding "${f.title}": the quote "${q.quote.slice(0, 80)}" does not appear verbatim in ${q.ref}; copy exact words`;
  }
  const quoted = new Set(f.quotes.map((q) => byRef.get(q.ref)!.persona));
  // The observation may only describe what the cited responses show.
  const named = mentionedNames(f.observation, allNames);
  const uncited = named.filter((n) => !cited.has(n));
  if (uncited.length) return `finding "${f.title}" names ${uncited.join(", ")} in the observation but cites no response from them; cite their responses or remove the names`;
  const unquoted = named.filter((n) => !quoted.has(n));
  if (unquoted.length) return `finding "${f.title}" attributes statements to ${unquoted.join(", ")} without quoting them; add a verbatim quote from each named participant`;
  const counts = countProblem(`${f.title}. ${f.observation}`, cited.size, total);
  if (counts) return `finding "${f.title}" ${counts}; counts and words like "all" or "unanimous" must match the distinct participants in its cited responses`;
  void input;
  return null;
}

function context(input: ResearchAnalysisInput) {
  const byRef = new Map(input.responses.map((r) => [r.ref, r]));
  const allNames = [...new Set([...input.personas.map((p) => p.name), ...input.responses.map((r) => r.persona)])];
  return { byRef, allNames, total: input.personas.length || allNames.length };
}

/** Problems with evidence references, or null. Used for the corrective retry and in tests. */
export function evidenceProblem(output: AnalysisOutput, input: ResearchAnalysisInput): string | null {
  const { byRef, allNames, total } = context(input);
  for (const f of output.findings) {
    const problem = findingProblem(f, input, byRef, allNames, total);
    if (problem) return problem;
  }
  return null;
}

/** Last resort: keep only findings that are fully grounded in their evidence. */
export function keepGroundedFindings(output: AnalysisOutput, input: ResearchAnalysisInput): AnalysisOutput | null {
  const { byRef, allNames, total } = context(input);
  const findings = output.findings.filter((f) => !findingProblem(f, input, byRef, allNames, total));
  return findings.length ? { findings } : null;
}

export function analyzeResponses(input: ResearchAnalysisInput, signal?: AbortSignal) {
  return generateStructured({
    language: input.config.project.research_language,
    prompt: researchAnalysisPrompt,
    input,
    schema: analysisOutput,
    temperature: 0.3,
    signal,
    // Long inputs and outputs; the default per-call limit is sized for single answers.
    timeoutMs: Math.max(config.limits.aiCallTimeoutMs, 180_000),
    check: (v) => evidenceProblem(v, input),
    attempts: 3,
    repair: (v) => keepGroundedFindings(v, input),
    mock: mockAnalysis,
  });
}

export const auditOutput = z.object({
  findings: z.array(
    z.object({
      ref: z.string(),
      claims: z
        .array(
          z.object({
            participant: z.string().describe("One participant's name; split group statements into one claim per participant"),
            statement: z.string(),
            supported: z.boolean().describe("True only if this participant's own cited responses say or clearly imply it"),
          }),
        )
        .describe("Every statement the title or observation attributes to a participant, one per participant"),
      title: z.string().min(3).max(160).describe("Corrected title: only supported claims, no sweeping words unless every participant supports it"),
      observation: z.string().max(1200).describe("Corrected observation keeping only supported claims; empty if nothing meaningful remains"),
    }),
  ),
});

/**
 * Second pass: an editor prompt checks every statement in each finding's observation against the
 * cited responses, correcting over-generalised attributions and dropping findings with nothing left.
 * Revisions must still pass the deterministic grounding checks; anything else keeps the original.
 * If the audit call itself fails, the findings are returned unchanged.
 */
export async function auditFindings(output: AnalysisOutput, input: ResearchAnalysisInput, signal?: AbortSignal): Promise<{ findings: AnalysisOutput["findings"]; revised: number; removed: number; audited: boolean; flagged: number; rejected: string[] }> {
  const { byRef, allNames, total } = context(input);
  const refs = output.findings.map((_, i) => `F${i + 1}`);
  try {
    const result = await generateStructured({
      language: input.config.project.research_language,
      prompt: findingAuditPrompt,
      input: {
        findings: output.findings.map((f, i) => ({
          ref: refs[i],
          title: f.title,
          observation: f.observation,
          evidence: f.evidence.map((e) => byRef.get(e)).filter((r): r is NonNullable<typeof r> => Boolean(r)).map((r) => ({ ref: r.ref, persona: r.persona, response: r.response })),
        })),
      },
      schema: auditOutput,
      temperature: 0,
      signal,
      timeoutMs: Math.max(config.limits.aiCallTimeoutMs, 180_000),
      mock: (i) => ({ findings: i.findings.map((f) => ({ ref: f.ref, claims: [], title: f.title, observation: f.observation })) }),
    });
    const verdicts = new Map(result.data.findings.map((v) => [v.ref, v]));
    let revised = 0;
    let removed = 0;
    let flagged = 0;
    const rejected: string[] = [];
    const findings = output.findings.flatMap((f, i) => {
      const v = verdicts.get(refs[i]);
      if (!v || v.claims.every((c) => c.supported)) return [f];
      flagged++;
      if (v.observation.trim().length < 10) {
        removed++;
        return [];
      }
      const candidate = { ...f, title: v.title, observation: v.observation };
      const problem = findingProblem(candidate, input, byRef, allNames, total);
      if (problem) {
        rejected.push(problem);
        return [f];
      }
      revised++;
      return [candidate];
    });
    return { findings: findings.length ? findings : output.findings, revised, removed, audited: true, flagged, rejected };
  } catch (err) {
    if (err instanceof Error && err.name === "AiUnavailableError") throw err;
    return { findings: output.findings, revised: 0, removed: 0, audited: false, flagged: 0, rejected: [err instanceof Error ? `${err.name}: ${err.message.slice(0, 200)}` : "audit failed"] };
  }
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
      quotes: rs.slice(0, 3).map((r) => ({ ref: r.ref, quote: r.response.slice(0, 60) })),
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
        quotes: [positive[0], negative[0]].map((r) => ({ ref: r.ref, quote: r.response.slice(0, 60) })),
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
      quotes: [{ ref: concerned[0].ref, quote: concerned[0].concerns[0].slice(0, 120) }],
    });
  }
  return { findings };
}
