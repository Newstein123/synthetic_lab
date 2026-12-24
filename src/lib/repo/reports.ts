import "server-only";
import { must } from "@/lib/db/util";
import type { ReportLimitations, ReportSections } from "@/lib/research/report-types";
import type { Db } from "@/lib/supabase/server";
import { loadBrowserEvidence } from "./runs";

export async function listReports(db: Db, opts: { projectId?: string; limit?: number } = {}) {
  let q = db
    .from("research_reports")
    .select("id, run_id, project_id, title, generated_by, model, is_demo, version, created_at, updated_at, projects(name)")
    .order("updated_at", { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  return must(await q, "reports");
}

export async function getReport(db: Db, id: string) {
  const report = must(await db.from("research_reports").select("*").eq("id", id).single(), "report");
  const [run, findings, responses, decisions] = await Promise.all([
    db.from("simulation_runs").select("*").eq("id", report.run_id).single(),
    db.from("research_findings").select("*").eq("run_id", report.run_id).order("position"),
    db.from("simulation_responses").select("*").eq("run_id", report.run_id).order("question_position"),
    db.from("decision_actions").select("id, title, status").eq("project_id", report.project_id),
  ]);
  const runRow = must(run, "run");
  const responseRows = must(responses, "responses");
  const { steps } = runRow.runner === "browser" ? await loadBrowserEvidence(db, runRow.id, responseRows) : { steps: [] };
  const previous = runRow.runner === "browser" ? await previousUsabilityReport(db, runRow.experiment_id, runRow.run_number) : null;
  return {
    report: { ...report, sections: report.sections as unknown as ReportSections, limitations: report.limitations as unknown as ReportLimitations },
    run: runRow,
    findings: must(findings, "findings"),
    responses: responseRows,
    steps,
    decisions: must(decisions, "decisions"),
    previous,
  };
}

/** The usability issues of the latest earlier run of the same experiment that has them, for comparison. */
async function previousUsabilityReport(db: Db, experimentId: string, runNumber: number) {
  const { data: runs } = await db
    .from("simulation_runs")
    .select("id, run_number")
    .eq("experiment_id", experimentId)
    .eq("status", "completed")
    .lt("run_number", runNumber)
    .order("run_number", { ascending: false })
    .limit(5);
  if (!runs?.length) return null;
  const { data: reports } = await db.from("research_reports").select("id, run_id, sections").in("run_id", runs.map((r) => r.id));
  for (const r of runs) {
    const report = reports?.find((x) => x.run_id === r.id);
    const issues = (report?.sections as unknown as ReportSections | undefined)?.ux_issues;
    if (report && issues) return { reportId: report.id, runNumber: r.run_number, issues };
  }
  return null;
}
export type ReportDetail = Awaited<ReturnType<typeof getReport>>;
