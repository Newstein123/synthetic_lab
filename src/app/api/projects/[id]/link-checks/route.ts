import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { startLinkCheck } from "@/lib/repo/link-checks";
import { linkCheckInput } from "@/lib/validation";

/** Queues a link check of the project's website; the browser worker runs it. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/link-checks">) => {
  const session = await requireApiSession();
  const check = await startLinkCheck(session, (await ctx.params).id, linkCheckInput.parse(await readJson(req)));
  return json({ check }, 202);
});
