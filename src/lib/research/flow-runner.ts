import "server-only";
import type { ExperimentConfig } from "@/lib/db/types";
import { adminClient } from "@/lib/supabase/admin";
import { stepPassed } from "./flow-summary";

/*
 * Moves running flows forward. All of a flow run's test runs are created when it starts; later
 * steps wait ("waiting") until the step before them has finished its tasks. Advancing is
 * idempotent: the worker calls it after every run and on a timer, and the flow page calls it
 * while open, so a step is started at most once (compare-and-set on current_position).
 */

// The step's tasks are final once its run is analysing (or ended); the next step can start then.
const TASKS_DONE = new Set(["analyzing", "completed", "failed", "cancelled"]);
const ENDED = new Set(["completed", "failed", "cancelled"]);

type FlowRunRow = { id: string; owner_id: string; status: string; current_position: number; stop_on_failure: boolean; steps: unknown };

async function stopRemaining(flowRun: FlowRunRow, afterPosition: number, reason: string) {
  const a = adminClient();
  const { data: rest } = await a
    .from("simulation_runs")
    .select("id")
    .eq("flow_run_id", flowRun.id)
    .eq("owner_id", flowRun.owner_id)
    .gt("flow_position", afterPosition)
    .in("status", ["waiting", "queued"]);
  const ids = (rest ?? []).map((r) => r.id);
  if (!ids.length) return;
  await a.from("simulation_responses").update({ status: "failed", task_outcome: "cancelled", error: reason }).in("run_id", ids).in("status", ["pending", "running"]);
  await a.from("simulation_runs").update({ status: "cancelled", error: reason, finished_at: new Date().toISOString() }).in("id", ids);
}

/** Advances one flow run by at most one step. Returns its status afterwards. */
export async function advanceFlowRun(flowRunId: string): Promise<string | null> {
  const a = adminClient();
  const { data: flowRun } = await a
    .from("flow_runs")
    .select("id, owner_id, status, current_position, stop_on_failure, steps")
    .eq("id", flowRunId)
    .maybeSingle();
  if (!flowRun || flowRun.status !== "running") return flowRun?.status ?? null;

  const { data: runs } = await a
    .from("simulation_runs")
    .select("id, status, flow_position, experiment_config")
    .eq("flow_run_id", flowRun.id)
    .eq("owner_id", flowRun.owner_id)
    .order("flow_position");
  const p = flowRun.current_position;
  const current = runs?.find((r) => r.flow_position === p);
  const next = runs?.find((r) => r.flow_position === p + 1);
  const finish = (status: "finished" | "stopped", error: string | null = null) =>
    a.from("flow_runs").update({ status, error, finished_at: new Date().toISOString() }).eq("id", flowRun.id).eq("status", "running");

  if (!current) {
    await stopRemaining(flowRun, p, "Not run: an earlier step of the flow was deleted.");
    await finish("stopped", `Step ${p + 1} has no test run (it was deleted).`);
    return "stopped";
  }
  // A step left waiting (e.g. the flip below was interrupted): queue it now.
  if (current.status === "waiting") {
    await a.from("simulation_runs").update({ status: "queued" }).eq("id", current.id).eq("status", "waiting");
    return "running";
  }
  if (!TASKS_DONE.has(current.status)) return "running";

  const { data: attempts } = await a.from("simulation_responses").select("question_position, task_outcome").eq("run_id", current.id);
  const cfg = current.experiment_config as unknown as ExperimentConfig;
  const passed = current.status !== "cancelled" && stepPassed(cfg.questions, attempts ?? []);

  if (next && (passed || !flowRun.stop_on_failure)) {
    // Only the caller that moves current_position starts the next step.
    const { data: moved } = await a
      .from("flow_runs")
      .update({ current_position: p + 1 })
      .eq("id", flowRun.id)
      .eq("status", "running")
      .eq("current_position", p)
      .select("id");
    if (moved?.length) await a.from("simulation_runs").update({ status: "queued" }).eq("id", next.id).eq("status", "waiting");
    return "running";
  }
  if (next) {
    await stopRemaining(flowRun, p, `Not run: the flow stopped because step ${p + 1} did not complete all its tasks.`);
    await finish("stopped");
    return "stopped";
  }
  // Last step: finished once its report is written, so the summary has every step's issues.
  if (!ENDED.has(current.status)) return "running";
  await finish("finished");
  return "finished";
}

/** Advances every running flow run (called by the browser worker). */
export async function advanceActiveFlowRuns() {
  const { data } = await adminClient().from("flow_runs").select("id").eq("status", "running").limit(50);
  for (const row of data ?? []) await advanceFlowRun(row.id);
}
