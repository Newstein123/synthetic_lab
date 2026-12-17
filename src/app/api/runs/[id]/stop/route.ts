import { db } from "@/lib/db";
import { handler, json, NotFoundError } from "@/lib/http";
import { stopRun } from "@/lib/runner/registry";

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/runs/[id]/stop">) => {
  const { id } = await ctx.params;
  const run = await (await db()).get("test_runs", id);
  if (!run) throw new NotFoundError("Run not found");
  if (!stopRun(id)) return json({ error: "Run is not executing" }, 409);
  return json({ ok: true });
});
