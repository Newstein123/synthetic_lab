import { z } from "zod";
import { handler, json, readJson } from "@/lib/http";
import { resolveApproval } from "@/lib/runner/registry";

const body = z.object({ session_id: z.uuid(), approved: z.boolean() });

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/runs/[id]/approve">) => {
  const { id } = await ctx.params;
  const { session_id, approved } = body.parse(await readJson(req));
  if (!resolveApproval(id, session_id, approved)) return json({ error: "No pending approval for this session" }, 409);
  return json({ ok: true });
});
