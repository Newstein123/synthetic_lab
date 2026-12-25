import { requireApiSession } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { requestLoginCheck } from "@/lib/repo/test-sessions";

/** Queues a "Check login": a worker opens the test website with the saved login and reports what it sees. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-session/check">) => {
  const session = await requireApiSession();
  return json({ session: await requestLoginCheck(session, (await ctx.params).id) }, 202);
});
