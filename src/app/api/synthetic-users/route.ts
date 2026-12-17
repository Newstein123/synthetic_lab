import { aiStatus } from "@/lib/ai/gemini-client";
import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { createPersonas } from "@/lib/repo/personas";
import { personaCreate } from "@/lib/validation";

/** Saves one or more profiles (manual, or reviewed AI drafts). */
export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const input = personaCreate.parse(await readJson(req));
  // Profiles drafted by the mock provider are labelled as demo data.
  const isDemo = input.source === "ai" && aiStatus().provider === "mock";
  const personas = await createPersonas(session, input.project_id, input.profiles, input.source, isDemo);
  return json({ personas }, 201);
});
