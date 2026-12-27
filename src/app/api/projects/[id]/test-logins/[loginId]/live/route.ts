import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { getLiveView } from "@/lib/repo/test-sessions";

/** The login browser's latest screen; ?after=<seq> returns the frame only when it changed. */
export const GET = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]/live">) => {
  const { db } = await requireApiSession();
  const { id, loginId } = await ctx.params;
  const after = Number(new URL(req.url).searchParams.get("after") ?? -1);
  return json({ live: await getLiveView(db, id, loginId, Number.isFinite(after) ? after : -1) });
});
