import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { startFlowRun } from "@/lib/repo/flows";

/** Starts the flow: every step's test run is created now, and the first one is queued. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/flows/[id]/runs">) => {
  const session = await requireApiSession();
  const flowRun = await startFlowRun(session, (await ctx.params).id);
  return json({ flowRun }, 202);
});
