import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { cancelRecording, requestRecording, requestSave } from "@/lib/repo/test-sessions";

const body = z.object({ action: z.enum(["start", "save", "cancel"]) });

/** Drives a login recording: start (record this login again), save, or cancel. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]/record">) => {
  const session = await requireApiSession();
  const { id, loginId } = await ctx.params;
  const { action } = body.parse(await readJson(req));
  if (action === "start") return json({ login: await requestRecording(session, id, { loginId }) }, 202);
  if (action === "save") return json({ login: await requestSave(session, id, loginId) });
  await cancelRecording(session, id, loginId);
  return json({ ok: true });
});
