import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { requestLoginCheck } from "@/lib/repo/test-sessions";

/** Queues a "Check login": a worker opens the test website with this saved login and reports what it sees. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]/check">) => {
  const session = await requireApiSession();
  const { id, loginId } = await ctx.params;
  return json({ login: await requestLoginCheck(session, id, loginId) }, 202);
});
