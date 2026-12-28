import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { cancelLinkCheck } from "@/lib/repo/link-checks";

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/link-checks/[id]/cancel">) => {
  const session = await requireApiSession();
  await cancelLinkCheck(session, (await ctx.params).id);
  return json({ ok: true });
});
