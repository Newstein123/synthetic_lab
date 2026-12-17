import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { createExperiment } from "@/lib/repo/experiments";
import { experimentInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const experiment = await createExperiment(session, experimentInput.parse(await readJson(req)));
  return json({ experiment }, 201);
});
