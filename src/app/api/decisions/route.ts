import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { createDecision } from "@/lib/repo/decisions";
import { decisionInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const decision = await createDecision(session, decisionInput.parse(await readJson(req)));
  return json({ decision }, 201);
});
