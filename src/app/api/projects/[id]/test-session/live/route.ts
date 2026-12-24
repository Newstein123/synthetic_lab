import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { getLiveView } from "@/lib/repo/test-sessions";

/** The login browser's latest screen; ?after=<seq> returns the frame only when it changed. */
export const GET = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-session/live">) => {
  const { db } = await requireApiSession();
  const after = Number(new URL(req.url).searchParams.get("after") ?? -1);
  return json({ live: await getLiveView(db, (await ctx.params).id, Number.isFinite(after) ? after : -1) });
});
