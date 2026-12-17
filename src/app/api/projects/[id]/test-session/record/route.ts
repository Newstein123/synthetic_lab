import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { cancelRecording, requestRecording, requestSave } from "@/lib/repo/test-sessions";

const body = z.object({ action: z.enum(["start", "save", "cancel"]) });

/** Drives a login recording: start (open a window on the worker), save, or cancel. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-session/record">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const { action } = body.parse(await readJson(req));
  if (action === "start") return json({ session: await requestRecording(session, id) }, 202);
  if (action === "save") return json({ session: await requestSave(session, id) });
  await cancelRecording(session, id);
  return json({ ok: true });
});
