import { after } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { ConflictError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { assertWithinAiBudget } from "@/lib/ai/usage";
import { aiRateLimit } from "@/lib/rate-limit";
import { getRun } from "@/lib/repo/runs";
import { isWorkerActive, processRun } from "@/lib/research/run-worker";

// Vercel Hobby allows at most 300 s. A longer run resumes from its saved progress (see run-worker).
export const maxDuration = 300;

/** Re-runs analysis and report generation on the stored responses. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]/reanalyze">) => {
  const session = await requireApiSession();
  await aiRateLimit(session.db);
  await assertWithinAiBudget(session.db);
  const run = await getRun(session.db, (await ctx.params).id);
  if (run.status !== "completed" || isWorkerActive(run.id)) throw new ConflictError("Only completed runs can be re-analysed.");
  if (run.provider === "demo") throw new ConflictError("Demo runs contain copied results and cannot be re-analysed.");
  after(() => processRun(run.id, { reanalyze: true }));
  return json({ ok: true }, 202);
});
