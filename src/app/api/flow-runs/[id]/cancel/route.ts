import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { cancelFlowRun } from "@/lib/repo/flows";

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/flow-runs/[id]/cancel">) => {
  const session = await requireApiSession();
  await cancelFlowRun(session, (await ctx.params).id);
  return json({ ok: true });
});
