import { analyzeRun } from "@/lib/analysis/analyze";
import { db } from "@/lib/db";
import { ConflictError, handler, json, NotFoundError } from "@/lib/http";
import { isRunActive } from "@/lib/runner/registry";

/** Re-runs evidence analysis for a finished live run (in the background). */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]/analyze">) => {
  const { id } = await ctx.params;
  const store = await db();
  const run = await store.get("test_runs", id);
  if (!run) throw new NotFoundError("Run not found");
  if (run.is_demo) throw new ConflictError("Demo runs cannot be re-analyzed");
  if (isRunActive(id) || run.analysis_status === "running") throw new ConflictError("Analysis is already in progress");
  await store.update("test_runs", id, { analysis_status: "running" });
  void analyzeRun(id)
    .then(() => store.update("test_runs", id, { analysis_status: "done" }))
    .catch(async (err) => {
      console.error("[analysis]", err);
      await store.update("test_runs", id, { analysis_status: "failed" });
    });
  return json({ ok: true }, 202);
});
