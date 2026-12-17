import { z } from "zod";
import { customizeSyntheticUser } from "@/lib/ai/persona-service";
import { handler, json, readJson } from "@/lib/http";
import { syntheticUserInput } from "@/lib/validation";

const body = z.object({
  profile: syntheticUserInput,
  instruction: z.string().trim().min(3).max(1000),
});

export const POST = handler(async (req: Request) => {
  const { profile, instruction } = body.parse(await readJson(req));
  const { project_id, avatar_color, source, ...editable } = profile;
  const updated = await customizeSyntheticUser(editable, instruction);
  return json({ profile: { ...updated, project_id, avatar_color, source } });
});
