import { handler, json, NotFoundError } from "@/lib/http";
import { deleteRunCascade, getRunDetail } from "@/lib/repo/runs";
import { isRunActive } from "@/lib/runner/registry";

type Ctx = RouteContext<"/api/runs/[id]">;

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const detail = await getRunDetail((await ctx.params).id);
  if (!detail) throw new NotFoundError("Run not found");
  return json(detail);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (isRunActive(id)) return json({ error: "Stop the run before deleting it" }, 409);
  await deleteRunCascade(id);
  return json({ ok: true });
});
