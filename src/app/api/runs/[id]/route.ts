import { after } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { ACTIVE_RUN_STATUSES } from "@/lib/db/types";
import { handler, json } from "@/lib/http";
import { deleteRun, getRunDetail } from "@/lib/repo/runs";
import { isWorkerActive, processRun } from "@/lib/research/run-worker";

// Vercel Hobby allows at most 300 s. A longer run resumes from its saved progress (see run-worker).
export const maxDuration = 300;

/**
 * Run status for polling. If an active run has not reported progress recently
 * (for example after a server restart), the worker is resumed from the
 * database state.
 */
export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]">) => {
  const session = await requireApiSession();
  const detail = await getRunDetail(session.db, (await ctx.params).id);
  const { run } = detail;
  const last = new Date(run.heartbeat_at ?? run.created_at).getTime();
  // Analysis reports progress only when it starts, so it counts as dead only after outliving any function.
  const staleMs = run.status === "analyzing" ? (maxDuration + 30) * 1000 : config.limits.staleRunMs;
  const stale = Date.now() - last > staleMs;
  // Browser runs are resumed by the browser worker (claim_browser_run), not here.
  const resumed = run.runner === "server" && ACTIVE_RUN_STATUSES.includes(run.status as never) && stale && !isWorkerActive(run.id);
  if (resumed) after(() => processRun(run.id));
  return json({ ...detail, resumed });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]">) => {
  const session = await requireApiSession();
  await deleteRun(session, (await ctx.params).id);
  return json({ ok: true });
});
