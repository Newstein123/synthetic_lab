import { requireApiSession } from "@/lib/auth";
import { must } from "@/lib/db/util";
import { handler, json } from "@/lib/http";
import { getFlowRunDetail } from "@/lib/repo/flows";
import { advanceFlowRun } from "@/lib/research/flow-runner";

/** The flow run's progress and summary. Polling also moves it to its next step when one is due. */
export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/flow-runs/[id]">) => {
  const { db } = await requireApiSession();
  const { id } = await ctx.params;
  // Read through the user's client first, so only the owner's flow runs are advanced.
  const own = must(await db.from("flow_runs").select("status").eq("id", id).single(), "flow run");
  if (own.status === "running") await advanceFlowRun(id);
  return json(await getFlowRunDetail(db, id));
});
