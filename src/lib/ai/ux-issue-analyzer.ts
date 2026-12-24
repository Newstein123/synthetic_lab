import "server-only";
import { z } from "zod";
import { config } from "@/lib/config";
import { UNFINISHED_OUTCOMES, UX_CATEGORIES, UX_SEVERITIES } from "@/lib/research/ux-issues";
import { countProblem, mentionedNames } from "./claims";
import { generateStructured, type InlineImage } from "./gemini-client";
import { uxIssuesPrompt, type UxIssueInput } from "./prompts/ux-issues.v1";
import { quoteAppears } from "./research-analyzer";

export const uxIssuesOutput = z.object({
  issues: z
    .array(
      z.object({
        title: z.string().min(3).max(160),
        severity: z.enum(UX_SEVERITIES),
        category: z.enum(UX_CATEGORIES),
        what_happened: z.string().min(10).max(800),
        suggested_fix: z.string().min(5).max(500),
        evidence: z.array(z.string()).min(1).max(30).describe("Step refs such as A3#5"),
        quotes: z
          .array(z.object({ step: z.string(), text: z.string().min(1).max(300) }))
          .max(6)
          .describe("Up to 2 verbatim excerpts from the thought or confusion note of cited steps"),
      }),
    )
    .max(12),
  other_explanations: z
    .array(z.object({ attempt: z.string().describe("Attempt ref such as A3"), reason: z.string().min(5).max(300) }))
    .max(40)
    .default([])
    .describe("Unfinished attempts not caused by a website issue, with the reason"),
});
export type UxIssuesOutput = z.infer<typeof uxIssuesOutput>;
type Issue = UxIssuesOutput["issues"][number];

/** Splits "A3#5" into its attempt ref and 1-based step number. */
export function parseStepRef(ref: string) {
  const m = /^\s*(A\d+)\s*#\s*(\d+)\s*$/.exec(ref);
  return m ? { attempt: m[1], n: Number(m[2]) } : null;
}

function context(input: UxIssueInput) {
  const attempts = new Map(input.attempts.map((a) => [a.ref, a]));
  const step = (ref: string) => {
    const p = parseStepRef(ref);
    const a = p && attempts.get(p.attempt);
    const s = a?.steps.find((x) => x.n === p!.n);
    return a && s ? { attempt: a, step: s } : null;
  };
  const names = [...new Set(input.personas.map((p) => p.name))];
  return { step, names, total: input.personas.length || names.length };
}

/** Problems with one quote, or null. */
function quoteProblem(issue: Issue, q: Issue["quotes"][number], ctx: ReturnType<typeof context>): string | null {
  const hit = ctx.step(q.step);
  if (!hit || !issue.evidence.includes(q.step)) return `issue "${issue.title}" quotes ${q.step}, which is not in its evidence list`;
  if (!quoteAppears(q.text, `${hit.step.thought ?? ""} ${hit.step.confusion ?? ""}`))
    return `issue "${issue.title}": the quote "${q.text.slice(0, 80)}" does not appear verbatim in the thought or confusion note of ${q.step}; copy exact words`;
  return null;
}

function issueProblem(issue: Issue, ctx: ReturnType<typeof context>): string | null {
  const unknown = issue.evidence.filter((ref) => !ctx.step(ref));
  if (unknown.length) return `issue "${issue.title}" cites unknown steps ${unknown.join(", ")}; cite steps as attempt ref + step number, e.g. A3#5`;
  const cited = new Set(issue.evidence.map((ref) => ctx.step(ref)!.attempt.persona));
  for (const q of issue.quotes) {
    const problem = quoteProblem(issue, q, ctx);
    if (problem) return problem;
  }
  const uncited = mentionedNames(`${issue.title} ${issue.what_happened}`, ctx.names).filter((n) => !cited.has(n));
  if (uncited.length) return `issue "${issue.title}" names ${uncited.join(", ")} but cites no step from them`;
  const counts = countProblem(`${issue.title}. ${issue.what_happened}`, cited.size, ctx.total);
  if (counts) return `issue "${issue.title}" ${counts}`;
  return null;
}

/** Unfinished attempts that no issue cites and no explanation covers. */
export function unaccountedAttempts(output: UxIssuesOutput, input: UxIssueInput) {
  const cited = new Set(output.issues.flatMap((i) => i.evidence.map((ref) => parseStepRef(ref)?.attempt)));
  const explained = new Set(output.other_explanations.map((e) => e.attempt.trim()));
  return input.attempts.filter((a) => UNFINISHED_OUTCOMES.includes(a.outcome) && !cited.has(a.ref) && !explained.has(a.ref)).map((a) => a.ref);
}

/** Problems with evidence, quotes or counts, or null. Used for the corrective retry and in tests. */
export function uxIssuesProblem(output: UxIssuesOutput, input: UxIssueInput): string | null {
  const ctx = context(input);
  for (const issue of output.issues) {
    const problem = issueProblem(issue, ctx);
    if (problem) return problem;
  }
  const missing = unaccountedAttempts(output, input);
  if (missing.length) return `attempts ${missing.join(", ")} did not finish but no issue cites them and other_explanations does not explain them; account for every unfinished attempt`;
  return null;
}

/** Last resort: drop quotes that are not verbatim, then keep only issues fully grounded in the recorded steps. */
export function keepGroundedIssues(output: UxIssuesOutput, input: UxIssueInput): UxIssuesOutput {
  const ctx = context(input);
  return {
    issues: output.issues.map((i) => ({ ...i, quotes: i.quotes.filter((q) => !quoteProblem(i, q, ctx)) })).filter((i) => !issueProblem(i, ctx)),
    other_explanations: output.other_explanations,
  };
}

export function analyzeUxIssues(input: UxIssueInput, images: InlineImage[], signal?: AbortSignal) {
  return generateStructured({
    language: input.config.project.research_language,
    prompt: uxIssuesPrompt,
    input,
    schema: uxIssuesOutput,
    images,
    temperature: 0.2,
    signal,
    timeoutMs: Math.max(config.limits.aiCallTimeoutMs, 180_000),
    check: (v) => uxIssuesProblem(v, input),
    attempts: 3,
    repair: (v) => keepGroundedIssues(v, input),
    mock: mockIssues,
  });
}

/** Deterministic issues used only by the mock provider: one per unfinished attempt, citing its last step. */
function mockIssues(input: UxIssueInput): UxIssuesOutput {
  const issues: Issue[] = [];
  for (const a of input.attempts) {
    const last = a.steps.at(-1);
    if (a.outcome === "completed" || !last) continue;
    const noted = [...a.steps].reverse().find((s) => s.confusion || s.thought);
    issues.push({
      title: `[Mock] Task ${a.task_position + 1} could not be completed`,
      severity: "blocker",
      category: "other",
      what_happened: `[Mock analysis] ${a.persona} stopped at step ${last.n} on ${last.page || "the last page"} (${a.outcome.replace("_", " ")}).`,
      suggested_fix: "Re-run with Gemini configured to get a real issue analysis.",
      evidence: [`${a.ref}#${last.n}`],
      quotes: noted && noted.n === last.n ? [{ step: `${a.ref}#${noted.n}`, text: (noted.confusion || noted.thought)!.slice(0, 80) }] : [],
    });
  }
  return { issues, other_explanations: [] };
}
