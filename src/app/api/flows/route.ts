import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { createFlow } from "@/lib/repo/flows";
import { flowInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const flow = await createFlow(session, flowInput.parse(await readJson(req)));
  return json({ flow }, 201);
});
