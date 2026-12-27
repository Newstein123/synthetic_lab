import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deleteFlow, updateFlow } from "@/lib/repo/flows";
import { flowUpdate } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/flows/[id]">) => {
  const session = await requireApiSession();
  const flow = await updateFlow(session, (await ctx.params).id, flowUpdate.parse(await readJson(req)));
  return json({ flow });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/flows/[id]">) => {
  const session = await requireApiSession();
  await deleteFlow(session, (await ctx.params).id);
  return json({ ok: true });
});
