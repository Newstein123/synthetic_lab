import { requireApiSession } from "@/lib/auth";
import { must } from "@/lib/db/util";
import { ConflictError } from "@/lib/errors";
import { handler, json, readJson } from "@/lib/http";
import { approvalInput } from "@/lib/validation";

/** A reviewer approves or denies a risky browser action that is waiting for a decision. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/runs/[id]/approvals">) => {
  const { db } = await requireApiSession();
  const { id } = await ctx.params;
  const { response_id, decision } = approvalInput.parse(await readJson(req));
  const pending = must(
    await db.from("simulation_responses").select("id, pending_approval").eq("id", response_id).eq("run_id", id).single(),
    "task attempt",
  );
  if (!pending.pending_approval) throw new ConflictError("This action is no longer waiting for approval.");
  must(
    await db.from("simulation_responses").update({ approval_decision: decision }).eq("id", response_id).eq("run_id", id).select("id").single(),
    "task attempt",
  );
  return json({ ok: true });
});
