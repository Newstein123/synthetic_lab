import { requireApiSession } from "@/lib/auth";
import { InputError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { addStimulus, listStimuli } from "@/lib/repo/stimuli";
import { stimulusCaption } from "@/lib/validation";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/experiments/[id]/stimuli">) => {
  const session = await requireApiSession();
  return json({ stimuli: await listStimuli(session.db, (await ctx.params).id) });
});

/** Uploads one screenshot or mockup (multipart: file, caption). */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/experiments/[id]/stimuli">) => {
  const session = await requireApiSession();
  const form = await req.formData().catch(() => {
    throw new InputError("Expected a multipart form with an image file");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new InputError("Choose an image to upload");
  const caption = stimulusCaption.parse(form.get("caption") ?? "");
  const stimulus = await addStimulus(session, (await ctx.params).id, file, caption);
  return json({ stimulus: { id: stimulus.id } }, 201);
});
