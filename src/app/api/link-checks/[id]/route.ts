import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { deleteLinkCheck, getLinkCheck } from "@/lib/repo/link-checks";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/link-checks/[id]">) => {
  const { db } = await requireApiSession();
  return json(await getLinkCheck(db, (await ctx.params).id));
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/link-checks/[id]">) => {
  const session = await requireApiSession();
  await deleteLinkCheck(session, (await ctx.params).id);
  return json({ ok: true });
});
