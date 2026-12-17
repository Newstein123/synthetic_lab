import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deleteDecision, updateDecision } from "@/lib/repo/decisions";
import { decisionUpdate } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/decisions/[id]">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const decision = await updateDecision(session, id, decisionUpdate.parse(await readJson(req)));
  return json({ decision });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/decisions/[id]">) => {
  const session = await requireApiSession();
  await deleteDecision(session, (await ctx.params).id);
  return json({ ok: true });
});
