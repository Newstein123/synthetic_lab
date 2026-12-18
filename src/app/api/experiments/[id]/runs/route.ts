import { after } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { createRun } from "@/lib/repo/runs";
import { processRun } from "@/lib/research/run-worker";

// Vercel Hobby allows at most 300 s. A longer run resumes from its saved progress (see run-worker).
export const maxDuration = 300;

/** Starts a simulation run. Returns immediately; the worker continues in the background. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/experiments/[id]/runs">) => {
  const session = await requireApiSession();
  await rateLimit(session.db, "run", 10, 60_000);
  const run = await createRun(session, (await ctx.params).id);
  // Usability (browser) runs are picked up by the browser worker process.
  if (run.runner === "server") after(() => processRun(run.id));
  return json({ run }, 202);
});
