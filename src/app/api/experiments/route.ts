import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { assertTypeOffered, createExperiment } from "@/lib/repo/experiments";
import { experimentInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const input = experimentInput.parse(await readJson(req));
  assertTypeOffered(input.type);
  const experiment = await createExperiment(session, input);
  return json({ experiment }, 201);
});
