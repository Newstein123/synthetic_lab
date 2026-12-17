import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deleteExperiment, updateExperiment } from "@/lib/repo/experiments";
import { experimentUpdate } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/experiments/[id]">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const experiment = await updateExperiment(session, id, experimentUpdate.parse(await readJson(req)));
  return json({ experiment });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/experiments/[id]">) => {
  const session = await requireApiSession();
  await deleteExperiment(session, (await ctx.params).id);
  return json({ ok: true });
});
