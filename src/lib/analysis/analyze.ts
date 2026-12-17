import { isAiConfigured } from "@/lib/ai/gemini";
import { generateUsabilityReport, type AiReport } from "@/lib/ai/report-service";
import { db, newId, now } from "@/lib/db";
import type { FindingRow, RecommendationRow, RunReport } from "@/lib/db/types";
import { getRunDetail, type RunDetail } from "@/lib/repo/runs";
import { computeSignals, type RuleFinding } from "./signals";

function rulesSummary(data: RunDetail, signals: RuleFinding[]): RunReport {
  const results = data.sessions.flatMap((s) => s.task_results);
  const completed = results.filter((r) => r.status === "completed").length;
  const failedTasks = data.tasks.filter((t) =>
    data.sessions.some((s) => s.task_results.find((r) => r.task_id === t.id)?.status === "failed"),
  );
  return {
    executive_summary:
      `${data.sessions.length} synthetic users attempted ${data.tasks.length} tasks; ${completed} of ${results.length} task attempts were completed. ` +
      (failedTasks.length ? `Failures occurred in: ${failedTasks.map((t) => `“${t.title}”`).join(", ")}. ` : "No task failures were recorded. ") +
      `${signals.length} automated signal(s) were detected from the action trace. AI interpretation was not available for this analysis.`,
    strengths: data.tasks
      .filter((t) => data.sessions.every((s) => s.task_results.find((r) => r.task_id === t.id)?.status === "completed"))
      .map((t) => `All synthetic users completed “${t.title}”.`),
    persona_comparison: data.sessions.map((s) => {
      const done = s.task_results.filter((r) => r.status === "completed").length;
      const steps = s.task_results.reduce((n, r) => n + r.steps, 0);
      return { synthetic_user_id: s.synthetic_user_id, summary: `Completed ${done}/${data.tasks.length} tasks in ${steps} steps.` };
    }),
    generated_by: "rules",
    generated_at: now(),
  };
}

/**
 * Evidence-based analysis: deterministic signals first, then (if available)
 * an AI report whose findings must cite recorded actions. Replaces previous findings.
 */
export async function analyzeRun(runId: string) {
  const store = await db();
  const data = await getRunDetail(runId);
  if (!data) throw new Error("Run not found");
  const signals = computeSignals(data);

  let ai: { report: AiReport; refs: Map<string, string> } | null = null;
  if (isAiConfigured() && data.actions.length) {
    try {
      ai = await generateUsabilityReport(data, signals);
    } catch (err) {
      console.error("[analysis] AI report failed; falling back to rules", err);
    }
  }

  const ts = now();
  const findings: FindingRow[] = [];
  const recs: RecommendationRow[] = [];
  const actionById = new Map(data.actions.map((a) => [a.id, a]));
  const sessionUser = new Map(data.sessions.map((s) => [s.id, s.synthetic_user_id]));
  const shotsFor = (actionIds: string[]) =>
    [...new Set(actionIds.map((id) => actionById.get(id)?.screenshot_id).filter((x): x is string => Boolean(x)))].slice(0, 4);

  const aiByRule = new Map<string, AiReport["findings"][number]>();
  for (const f of ai?.report.findings ?? []) if (f.rule_ref) aiByRule.set(f.rule_ref.trim(), f);

  for (const s of signals) {
    const enriched = aiByRule.get(s.ref);
    const id = newId();
    const extraIds = (enriched?.evidence_refs ?? []).map((r) => ai!.refs.get(r.trim())).filter((x): x is string => Boolean(x));
    const actionIds = [...new Set([...s.action_ids, ...extraIds])];
    findings.push({
      id,
      run_id: runId,
      project_id: data.run.project_id,
      title: enriched?.title ?? s.title,
      severity: enriched?.severity ?? s.severity,
      category: s.category,
      description: enriched?.description ?? s.description,
      evidence: {
        observed: s.observed,
        observed_source: "recorded",
        action_ids: actionIds,
        screenshot_ids: s.screenshot_ids.length ? s.screenshot_ids : shotsFor(actionIds),
        synthetic_user_ids: s.synthetic_user_ids,
        task_ids: s.task_ids,
      },
      ai_interpretation: enriched?.ai_interpretation ?? null,
      source: enriched ? "ai" : "rule",
      created_at: ts,
    });
    recs.push({
      id: newId(),
      finding_id: id,
      run_id: runId,
      title: enriched?.recommendation.title ?? s.recommendation.title,
      description: enriched?.recommendation.description ?? s.recommendation.description,
      effort: enriched?.recommendation.effort ?? "medium",
      source: enriched ? "ai" : "rule",
      created_at: ts,
    });
  }

  const knownRules = new Set(signals.map((s) => s.ref));
  for (const f of ai?.report.findings ?? []) {
    if (f.rule_ref && knownRules.has(f.rule_ref.trim())) continue;
    const actionIds = f.evidence_refs.map((r) => ai!.refs.get(r.trim())).filter((x): x is string => Boolean(x));
    if (!actionIds.length) continue; // evidence-based only
    const id = newId();
    const actions = actionIds.map((a) => actionById.get(a)!);
    findings.push({
      id,
      run_id: runId,
      project_id: data.run.project_id,
      title: f.title,
      severity: f.severity,
      category: f.category,
      description: f.description,
      evidence: {
        observed: f.observed_evidence,
        observed_source: "ai_summary",
        action_ids: actionIds,
        screenshot_ids: shotsFor(actionIds),
        synthetic_user_ids: [...new Set(actions.map((a) => sessionUser.get(a.session_id)).filter((x): x is string => Boolean(x)))],
        task_ids: [...new Set(actions.map((a) => a.task_id))],
      },
      ai_interpretation: f.ai_interpretation,
      source: "ai",
      created_at: ts,
    });
    recs.push({ id: newId(), finding_id: id, run_id: runId, ...f.recommendation, source: "ai", created_at: ts });
  }

  const report: RunReport = ai
    ? {
        executive_summary: ai.report.executive_summary,
        strengths: ai.report.strengths,
        persona_comparison: ai.report.persona_comparison
          .map((p) => ({
            synthetic_user_id: data.syntheticUsers.find((u) => u.name.toLowerCase() === p.synthetic_user_name.toLowerCase())?.id ?? "",
            summary: p.summary,
          }))
          .filter((p) => p.synthetic_user_id),
        generated_by: "ai",
        generated_at: ts,
      }
    : rulesSummary(data, signals);

  await store.remove("recommendations", { run_id: runId });
  await store.remove("findings", { run_id: runId });
  await store.insert("findings", findings);
  await store.insert("recommendations", recs);
  await store.update("test_runs", runId, { report });
  return { findings: findings.length, ai: Boolean(ai) };
}
