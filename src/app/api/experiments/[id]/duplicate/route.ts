import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { duplicateExperiment } from "@/lib/repo/experiments";

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/experiments/[id]/duplicate">) => {
  const session = await requireApiSession();
  const experiment = await duplicateExperiment(session, (await ctx.params).id);
  return json({ experiment }, 201);
});
