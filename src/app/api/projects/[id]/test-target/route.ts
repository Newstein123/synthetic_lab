import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { clearTestTarget, setTestTarget, updateTestAccess } from "@/lib/repo/projects";
import { testAccessInput, testTargetInput } from "@/lib/validation";

/** Sets the authorized website for usability tests (requires explicit confirmation). */
export const PUT = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-target">) => {
  const session = await requireApiSession();
  const input = testTargetInput.parse(await readJson(req));
  return json(await setTestTarget(session, (await ctx.params).id, input));
});

/** Regenerates the access header value or switches pre-approved risky clicks on or off. */
export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-target">) => {
  const session = await requireApiSession();
  const input = testAccessInput.parse(await readJson(req));
  return json({ project: await updateTestAccess(session, (await ctx.params).id, input) });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-target">) => {
  const session = await requireApiSession();
  const project = await clearTestTarget(session, (await ctx.params).id);
  return json({ project });
});
