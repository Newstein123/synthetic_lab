import { z } from "zod";
import type { RuleFinding } from "@/lib/analysis/signals";
import type { RunDetail } from "@/lib/repo/runs";
import { generateStructured } from "./gemini";
import { REPORT_SYSTEM } from "./prompts/report";

export const aiReport = z.object({
  executive_summary: z.string().min(20).max(1500),
  strengths: z.array(z.string().max(300)).max(5),
  persona_comparison: z
    .array(z.object({ synthetic_user_name: z.string(), summary: z.string().max(400) }))
    .max(10),
  findings: z
    .array(
      z.object({
        rule_ref: z.string().nullable().describe("Ref like 'R2' if this finding interprets an automated signal; else null"),
        title: z.string().min(5).max(160),
        severity: z.enum(["critical", "high", "medium", "low"]),
        category: z.enum(["task_failure", "repeated_actions", "navigation", "confusing_element", "error_handling", "content", "other"]),
        description: z.string().max(600),
        observed_evidence: z.string().max(600).describe("Strictly factual: what the trace shows (actions, URLs, messages). No speculation."),
        evidence_refs: z.array(z.string()).min(1).max(12).describe("Action refs like 'A17' that support the finding"),
        ai_interpretation: z.string().max(600).describe("Your interpretation of WHY this happened and its impact on users"),
        recommendation: z.object({
          title: z.string().max(160),
          description: z.string().max(600),
          effort: z.enum(["low", "medium", "high"]),
        }),
      }),
    )
    .max(12),
});
export type AiReport = z.infer<typeof aiReport>;

/** Compact, reference-able trace for the report prompt. */
export function buildTrace(data: RunDetail) {
  const refs = new Map<string, string>(); // "A12" -> action id
  const lines: string[] = [];
  data.actions.forEach((a, i) => refs.set(`A${i + 1}`, a.id));
  const refOf = new Map([...refs].map(([k, v]) => [v, k]));

  for (const session of data.sessions) {
    const user = data.syntheticUsers.find((u) => u.id === session.synthetic_user_id);
    lines.push(`\n## ${user?.name ?? "User"} — ${user?.archetype ?? ""} (${user?.experience_level}, tech ${user?.technical_knowledge}, patience ${user?.patience})`);
    if (session.error) lines.push(`Session error: ${session.error}`);
    for (const task of data.tasks) {
      const r = session.task_results.find((x) => x.task_id === task.id);
      lines.push(`### Task ${task.position + 1} "${task.title}" → ${r?.status ?? "n/a"} in ${r?.steps ?? 0} steps. ${r?.reason ?? ""}`);
      for (const a of data.actions.filter((x) => x.session_id === session.id && x.task_id === task.id)) {
        const path = (() => {
          try {
            return new URL(a.url_before ?? "").pathname;
          } catch {
            return a.url_before ?? "";
          }
        })();
        lines.push(
          `${refOf.get(a.id)} [${path}] ${a.action_type} ${a.target_description ?? ""}${a.value ? ` "${a.value}"` : ""} → ${a.outcome}${a.error ? ` (${a.error})` : ""}${a.ai_confusion ? ` | persona confusion: ${a.ai_confusion}` : ""}`,
        );
      }
    }
  }
  return { trace: lines.join("\n"), refs };
}

/** Usability report generation over recorded evidence. */
export async function generateUsabilityReport(data: RunDetail, signals: RuleFinding[]) {
  const { trace, refs } = buildTrace(data);
  const signalText = signals.length
    ? signals.map((s) => `${s.ref} [${s.severity}/${s.category}] ${s.title} — observed: ${s.observed}`).join("\n")
    : "(none)";
  const report = await generateStructured({
    task: "usability report generation",
    system: REPORT_SYSTEM,
    content: `Product: ${data.project?.name} — ${data.project?.description ?? ""}
Website: ${data.application?.base_url ?? ""}
Scenario: ${data.scenario?.name} — objective: ${data.scenario?.objective ?? ""}

Tasks:
${data.tasks.map((t) => `${t.position + 1}. ${t.title} — completion: ${t.success_criteria}`).join("\n")}

Automated signals (deterministic, from the trace):
${signalText}

Recorded action trace (refs A1..A${refs.size}):
${trace}

Return the report JSON.`,
    schema: aiReport,
    temperature: 0.3,
    timeoutMs: 120_000,
    check: (r) => {
      const unknown = r.findings.flatMap((f) => f.evidence_refs).filter((ref) => !refs.has(ref.trim()));
      return unknown.length ? `unknown evidence refs: ${unknown.slice(0, 5).join(", ")} — only use refs from the trace` : null;
    },
  });
  return { report, refs };
}
