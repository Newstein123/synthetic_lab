import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { requestCancel } from "@/lib/repo/runs";

/** Cancellation is cooperative: the worker stops before the next model call. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]/cancel">) => {
  const session = await requireApiSession();
  const run = await requestCancel(session, (await ctx.params).id);
  return json({ run });
});
