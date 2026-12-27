import "server-only";
import type { z } from "zod";
import type { Session } from "@/lib/auth";
import type { ExperimentConfig } from "@/lib/db/types";
import { must } from "@/lib/db/util";
import { isUsability } from "@/lib/domain";
import { ConflictError, InputError } from "@/lib/errors";
import { summarizeFlow, type FlowStepInput } from "@/lib/research/flow-summary";
import type { UxIssue } from "@/lib/research/ux-issues";
import type { Db } from "@/lib/supabase/server";
import type { flowInput, flowUpdate } from "@/lib/validation";
import { createRun } from "./runs";

/*
 * Flows: usability tests of one project run one after another, e.g. a recruiter publishes and
 * invites, then a candidate takes the assessment. Starting a flow creates every step's test run
 * up front (so budget, logins and the website are checked once); the steps after the first wait
 * until the one before them finishes (see research/flow-runner).
 */

/** Flows with their steps (in order, with each step's test and login) and latest run; all projects when no id. */
export async function listFlows(db: Db, projectId?: string) {
  let q = db
    .from("flows")
    .select(
      "id, name, project_id, stop_on_failure, created_at, projects(id, name), flow_steps(position, experiment_id, research_experiments(name, use_test_session, test_sessions(label)))",
    )
    .order("created_at", { ascending: false });
  if (projectId) q = q.eq("project_id", projectId);
  const flows = must(await q, "flows");
  let runsQ = db.from("flow_runs").select("id, flow_id, run_number, status, created_at").order("run_number", { ascending: false });
  if (projectId) runsQ = runsQ.eq("project_id", projectId);
  const { data: runs } = await runsQ;
  return flows.map((f) => ({
    id: f.id,
    name: f.name,
    project: f.projects,
    steps: [...f.flow_steps]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        name: s.research_experiments?.name ?? "",
        login_label: s.research_experiments?.use_test_session ? (s.research_experiments.test_sessions?.label ?? null) : null,
      })),
    last_run: (runs ?? []).find((r) => r.flow_id === f.id) ?? null,
  }));
}
export type FlowListItem = Awaited<ReturnType<typeof listFlows>>[number];

/** A project's usability tests, with the login each starts with, for the flow builder. */
export async function flowTestOptions(db: Db, projectId: string) {
  const rows = must(
    await db
      .from("research_experiments")
      .select("id, name, type, use_test_session, test_sessions(label)")
      .eq("project_id", projectId)
      .neq("status", "archived")
      .order("created_at"),
    "usability tests",
  );
  return rows
    .filter((r) => isUsability(r.type))
    .map((r) => ({ id: r.id, name: r.name, login_label: r.use_test_session ? (r.test_sessions?.label ?? null) : null }));
}

/** The flow, its steps with their tests and logins, and its runs, newest first. */
export async function getFlow(db: Db, id: string) {
  const flow = must(await db.from("flows").select("*, projects(id, name)").eq("id", id).single(), "flow");
  const steps = must(
    await db
      .from("flow_steps")
      .select("position, experiment_id, research_experiments(id, name, type, use_test_session, test_sessions(label))")
      .eq("flow_id", id)
      .order("position"),
    "flow steps",
  );
  const runs = must(
    await db.from("flow_runs").select("id, run_number, status, current_position, created_at, finished_at").eq("flow_id", id).order("run_number", { ascending: false }),
    "flow runs",
  );
  return {
    flow,
    steps: steps.map((s) => ({
      position: s.position,
      experiment_id: s.experiment_id,
      name: s.research_experiments?.name ?? "",
      login_label: s.research_experiments?.use_test_session ? (s.research_experiments.test_sessions?.label ?? null) : null,
    })),
    runs,
  };
}
export type FlowDetail = Awaited<ReturnType<typeof getFlow>>;

/** Steps must be usability tests of the flow's project. */
async function assertSteps(db: Db, projectId: string, experimentIds: string[]) {
  const rows = must(await db.from("research_experiments").select("id, type").eq("project_id", projectId).in("id", experimentIds), "usability tests");
  if (rows.length !== new Set(experimentIds).size) throw new InputError("Every step must be a usability test of this project.");
  if (rows.some((r) => !isUsability(r.type))) throw new InputError("Only usability tests can be steps of a flow.");
}

async function replaceSteps(db: Db, flowId: string, projectId: string, experimentIds: string[]) {
  must(await db.from("flow_steps").delete().eq("flow_id", flowId).select("id"), "flow steps");
  must(
    await db
      .from("flow_steps")
      .insert(experimentIds.map((experiment_id, position) => ({ flow_id: flowId, project_id: projectId, position, experiment_id })))
      .select("id"),
    "flow steps",
  );
}

export async function createFlow({ db }: Session, input: z.infer<typeof flowInput>) {
  await assertSteps(db, input.project_id, input.experiment_ids);
  const flow = must(
    await db.from("flows").insert({ project_id: input.project_id, name: input.name, stop_on_failure: input.stop_on_failure }).select().single(),
    "flow",
  );
  await replaceSteps(db, flow.id, flow.project_id, input.experiment_ids);
  return flow;
}

/** Changes apply to future runs; each flow run keeps the steps it started with. */
export async function updateFlow({ db }: Session, id: string, input: z.infer<typeof flowUpdate>) {
  const { experiment_ids, ...fields } = input;
  const flow = must(await db.from("flows").update(fields).eq("id", id).select().single(), "flow");
  if (experiment_ids) {
    await assertSteps(db, flow.project_id, experiment_ids);
    await replaceSteps(db, id, flow.project_id, experiment_ids);
  }
  return flow;
}

export async function deleteFlow({ db }: Session, id: string) {
  const { data: running } = await db.from("flow_runs").select("id").eq("flow_id", id).eq("status", "running").limit(1);
  if (running?.length) throw new ConflictError("Cancel the running flow before deleting it.");
  must(await db.from("flows").delete().eq("id", id).select("id").single(), "flow");
}

/** Starts a flow run: creates every step's test run now; only the first is queued. */
export async function startFlowRun(session: Session, flowId: string) {
  const { db } = session;
  const { flow, steps } = await getFlow(db, flowId);
  if (!steps.length) throw new InputError("Add at least one usability test to the flow.");
  const { data: running } = await db.from("flow_runs").select("id").eq("flow_id", flowId).eq("status", "running").limit(1);
  if (running?.length) throw new ConflictError("This flow is already running. Wait for it to finish or cancel it.");
  const last = must(await db.from("flow_runs").select("run_number").eq("flow_id", flowId).order("run_number", { ascending: false }).limit(1), "flow runs");

  const insert = await db
    .from("flow_runs")
    .insert({
      flow_id: flow.id,
      project_id: flow.project_id,
      run_number: (last[0]?.run_number ?? 0) + 1,
      stop_on_failure: flow.stop_on_failure,
      steps: steps.map((s) => ({ position: s.position, experiment_id: s.experiment_id, name: s.name, login_label: s.login_label })),
    })
    .select()
    .single();
  if (insert.error?.code === "23505") throw new ConflictError("This flow was just started. Refresh the page.");
  const flowRun = must(insert, "flow run");

  const created: string[] = [];
  try {
    for (const step of steps) {
      try {
        created.push((await createRun(session, step.experiment_id, { runId: flowRun.id, position: step.position })).id);
      } catch (err) {
        if (err instanceof Error) err.message = `Step ${step.position + 1} (${step.name}): ${err.message}`;
        throw err;
      }
    }
  } catch (err) {
    // All or nothing: a flow that can't run every step doesn't start.
    if (created.length) await db.from("simulation_runs").delete().in("id", created);
    await db.from("flow_runs").delete().eq("id", flowRun.id);
    throw err;
  }
  return flowRun;
}

/** Cancels a running flow: the active step is asked to stop and the waiting ones won't start. */
export async function cancelFlowRun({ db }: Session, id: string) {
  const flowRun = must(await db.from("flow_runs").select("id, status").eq("id", id).single(), "flow run");
  if (flowRun.status !== "running") throw new ConflictError("This flow is not running.");
  must(
    await db.from("flow_runs").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", id).eq("status", "running").select("id").single(),
    "flow run",
  );
  const { data: runs } = await db.from("simulation_runs").select("id, status").eq("flow_run_id", id);
  const waiting = (runs ?? []).filter((r) => r.status === "waiting").map((r) => r.id);
  if (waiting.length) {
    await db
      .from("simulation_responses")
      .update({ status: "failed", task_outcome: "cancelled", error: "Not run: the flow was cancelled." })
      .in("run_id", waiting)
      .eq("status", "pending");
    await db.from("simulation_runs").update({ status: "cancelled", error: "Not run: the flow was cancelled.", finished_at: new Date().toISOString() }).in("id", waiting);
  }
  const active = (runs ?? []).filter((r) => r.status === "queued" || r.status === "running").map((r) => r.id);
  if (active.length) await db.from("simulation_runs").update({ cancel_requested: true }).in("id", active);
}

type StepRun = { id: string; status: string; run_number: number; flow_position: number | null; experiment_config: unknown };

async function stepInputs(db: Db, flowRun: { id: string; steps: unknown }, runs: StepRun[], previousIssues: Map<number, UxIssue[]> | null) {
  const ids = runs.map((r) => r.id);
  const [responses, reports] = await Promise.all([
    ids.length
      ? db.from("simulation_responses").select("run_id, question_position, task_outcome, response, persona_snapshots(profile)").in("run_id", ids)
      : Promise.resolve({ data: [], error: null }),
    ids.length ? db.from("research_reports").select("run_id, sections").in("run_id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  const frozen = flowRun.steps as { position: number; name: string; login_label: string | null }[];
  return frozen.map((step): FlowStepInput => {
    const run = runs.find((r) => r.flow_position === step.position) ?? null;
    const cfg = run?.experiment_config as ExperimentConfig | undefined;
    const report = (reports.data ?? []).find((r) => r.run_id === run?.id);
    return {
      position: step.position,
      name: step.name,
      login_label: step.login_label,
      run: run && { id: run.id, status: run.status, run_number: run.run_number },
      tasks: (cfg?.questions ?? []).map((q) => ({ position: q.position, text: q.text })),
      attempts: (responses.data ?? [])
        .filter((r) => r.run_id === run?.id)
        .map((r) => ({
          question_position: r.question_position,
          task_outcome: r.task_outcome,
          response: r.response,
          persona_name: ((r.persona_snapshots?.profile as { name?: string } | null)?.name ?? "") as string,
        })),
      issues: report ? (((report.sections as { ux_issues?: UxIssue[] }).ux_issues ?? []) as UxIssue[]) : null,
      previousIssues: previousIssues?.get(step.position) ?? null,
    };
  });
}

/** A flow run with its step runs and the summary across them. */
export async function getFlowRunDetail(db: Db, id: string) {
  const flowRun = must(await db.from("flow_runs").select("*, flows(id, name, project_id, projects(name))").eq("id", id).single(), "flow run");
  const runs = must(
    await db.from("simulation_runs").select("id, status, run_number, flow_position, experiment_config").eq("flow_run_id", id).order("flow_position"),
    "test runs",
  );
  // The previous run of this flow, for "new / still present / not seen" per step.
  const { data: previous } = await db
    .from("flow_runs")
    .select("id, run_number")
    .eq("flow_id", flowRun.flow_id)
    .lt("run_number", flowRun.run_number)
    .neq("status", "cancelled")
    .order("run_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  let previousIssues: Map<number, UxIssue[]> | null = null;
  if (previous) {
    const { data: prevRuns } = await db.from("simulation_runs").select("id, flow_position").eq("flow_run_id", previous.id);
    const { data: prevReports } = prevRuns?.length
      ? await db.from("research_reports").select("run_id, sections").in("run_id", prevRuns.map((r) => r.id))
      : { data: [] };
    previousIssues = new Map(
      (prevReports ?? []).map((r) => [
        prevRuns!.find((p) => p.id === r.run_id)!.flow_position ?? -1,
        ((r.sections as { ux_issues?: UxIssue[] }).ux_issues ?? []) as UxIssue[],
      ]),
    );
  }
  const summary = summarizeFlow(await stepInputs(db, flowRun, runs, previousIssues));
  return { flowRun, summary, previous: previous ?? null };
}
export type FlowRunDetail = Awaited<ReturnType<typeof getFlowRunDetail>>;
