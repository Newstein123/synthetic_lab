import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { clearTestTarget, setTestTarget } from "@/lib/repo/projects";
import { testTargetInput } from "@/lib/validation";

/** Sets the authorized website for usability tests (requires explicit confirmation). */
export const PUT = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-target">) => {
  const session = await requireApiSession();
  const input = testTargetInput.parse(await readJson(req));
  const project = await setTestTarget(session, (await ctx.params).id, input);
  return json({ project });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-target">) => {
  const session = await requireApiSession();
  const project = await clearTestTarget(session, (await ctx.params).id);
  return json({ project });
});
