import type { BrowserActionRow, BrowserSessionRow, RunMetrics, TestRunRow } from "@/lib/db/types";

/** Pure metric computation shared by the run engine and the results UI. */
export function computeRunMetrics(
  run: Pick<TestRunRow, "started_at" | "finished_at">,
  sessions: BrowserSessionRow[],
  actions: Pick<BrowserActionRow, "id">[],
  taskCount: number,
): RunMetrics {
  const results = sessions.flatMap((s) => s.task_results);
  const completed = results.filter((r) => r.status === "completed").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const total = sessions.length * taskCount;
  const attempted = completed + failed;
  const start = run.started_at ? new Date(run.started_at).getTime() : null;
  const end = run.finished_at ? new Date(run.finished_at).getTime() : Date.now();
  return {
    personas: sessions.length,
    tasks_total: total,
    tasks_completed: completed,
    tasks_failed: failed,
    success_rate: attempted ? completed / attempted : 0,
    total_actions: actions.length,
    duration_ms: start ? Math.max(0, end - start) : 0,
  };
}
