import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deleteStimulus, updateStimulusCaption } from "@/lib/repo/stimuli";
import { stimulusCaption } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/experiments/[id]/stimuli/[stimulusId]">) => {
  const session = await requireApiSession();
  const { id, stimulusId } = await ctx.params;
  const body = (await readJson(req)) as { caption?: unknown };
  await updateStimulusCaption(session, id, stimulusId, stimulusCaption.parse(body.caption ?? ""));
  return json({ ok: true });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/experiments/[id]/stimuli/[stimulusId]">) => {
  const session = await requireApiSession();
  const { id, stimulusId } = await ctx.params;
  await deleteStimulus(session, id, stimulusId);
  return json({ ok: true });
});
