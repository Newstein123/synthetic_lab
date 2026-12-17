import { rm } from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";
import { db } from "@/lib/db";
import type { Severity, TestRunRow } from "@/lib/db/types";
import { isRunActive } from "@/lib/runner/registry";

const EXECUTING = new Set(["queued", "running", "awaiting_approval", "analyzing"]);

/** Runs left "running" by a previous server process can never finish; mark them interrupted. */
async function reconcile(run: TestRunRow): Promise<TestRunRow> {
  if (run.mode !== "live" || !EXECUTING.has(run.status) || isRunActive(run.id)) return run;
  const store = await db();
  const patch = {
    status: "failed" as const,
    error: "Interrupted: the server stopped while this run was executing",
    finished_at: run.finished_at ?? new Date().toISOString(),
    analysis_status: run.analysis_status === "running" ? ("failed" as const) : run.analysis_status,
  };
  await store.update("test_runs", run.id, patch);
  const sessions = await store.list("browser_sessions", { run_id: run.id });
  for (const s of sessions) {
    if (s.status === "running" || s.status === "pending" || s.status === "awaiting_approval") {
      await store.update("browser_sessions", s.id, { status: "failed", error: patch.error, pending_approval: null, current_task_id: null });
    }
  }
  return { ...run, ...patch };
}

export async function listRuns(filter: { projectId?: string; scenarioId?: string } = {}) {
  const store = await db();
  const [rawRuns, scenarios, projects, sessions, findings] = await Promise.all([
    store.list(
      "test_runs",
      {
        ...(filter.projectId ? { project_id: filter.projectId } : {}),
        ...(filter.scenarioId ? { scenario_id: filter.scenarioId } : {}),
      },
      { orderBy: "created_at", ascending: false },
    ),
    store.list("test_scenarios"),
    store.list("projects"),
    store.list("browser_sessions"),
    store.list("findings"),
  ]);
  const runs = await Promise.all(rawRuns.map(reconcile));
  return runs.map((run) => ({
    ...run,
    scenario: scenarios.find((s) => s.id === run.scenario_id) ?? null,
    project: projects.find((p) => p.id === run.project_id) ?? null,
    session_count: sessions.filter((s) => s.run_id === run.id).length,
    finding_count: findings.filter((f) => f.run_id === run.id).length,
  }));
}

export async function getRunDetail(id: string) {
  const store = await db();
  const found = await store.get("test_runs", id);
  if (!found) return null;
  const run = await reconcile(found);
  const [scenario, project, sessions, actions, screenshots, findings, recommendations, tasks] =
    await Promise.all([
      store.get("test_scenarios", run.scenario_id),
      store.get("projects", run.project_id),
      store.list("browser_sessions", { run_id: id }, { orderBy: "created_at" }),
      store.list("browser_actions", { run_id: id }, { orderBy: "created_at" }),
      store.list("screenshots", { run_id: id }, { orderBy: "created_at" }),
      store.list("findings", { run_id: id }),
      store.list("recommendations", { run_id: id }),
      store.list("test_tasks", { scenario_id: run.scenario_id }, { orderBy: "position" }),
    ]);
  const userIds = sessions.map((s) => s.synthetic_user_id);
  const syntheticUsers = userIds.length ? await store.list("synthetic_users", { id: userIds }) : [];
  const application = scenario?.application_id
    ? await store.get("applications", scenario.application_id)
    : null;
  const severityRank: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  return {
    run,
    scenario,
    project,
    application,
    tasks,
    sessions,
    syntheticUsers,
    actions,
    screenshots,
    findings,
    recommendations,
  };
}

export type RunDetail = NonNullable<Awaited<ReturnType<typeof getRunDetail>>>;

export async function deleteRunCascade(runId: string) {
  const store = await db();
  const findings = await store.list("findings", { run_id: runId });
  if (findings.length) await store.remove("recommendations", { run_id: runId });
  await store.remove("findings", { run_id: runId });
  await store.remove("screenshots", { run_id: runId });
  await store.remove("browser_actions", { run_id: runId });
  await store.remove("browser_sessions", { run_id: runId });
  await store.remove("test_runs", { id: runId });
  await rm(path.join(config.dataDir, "screenshots", runId), { recursive: true, force: true });
}

export async function getDashboardStats() {
  const store = await db();
  const [projects, syntheticUsers, runs, sessions, findings] = await Promise.all([
    store.list("projects"),
    store.list("synthetic_users"),
    store.list("test_runs", undefined, { orderBy: "created_at", ascending: false }),
    store.list("browser_sessions"),
    store.list("findings", undefined, { orderBy: "created_at", ascending: false }),
  ]);
  const liveRunIds = new Set(runs.filter((r) => !r.is_demo).map((r) => r.id));
  const count = (pred: (r: (typeof sessions)[number]["task_results"][number]) => boolean, live: boolean) =>
    sessions
      .filter((s) => liveRunIds.has(s.run_id) === live)
      .reduce((n, s) => n + s.task_results.filter(pred).length, 0);
  return {
    projects: projects.length,
    syntheticUsers: syntheticUsers.length,
    testsExecuted: runs.filter((r) => !r.is_demo).length,
    demoRuns: runs.filter((r) => r.is_demo).length,
    tasksCompleted: count((t) => t.status === "completed", true),
    tasksAttempted: count((t) => t.status !== "not_started", true),
    demoTasksCompleted: count((t) => t.status === "completed", false),
    recentRuns: runs.slice(0, 5).map((r) => ({
      ...r,
      project: projects.find((p) => p.id === r.project_id) ?? null,
    })),
    recentFindings: findings.slice(0, 5).map((f) => ({
      ...f,
      run: runs.find((r) => r.id === f.run_id) ?? null,
    })),
  };
}
