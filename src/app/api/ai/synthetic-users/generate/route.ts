import { z } from "zod";
import { generateSyntheticUsers } from "@/lib/ai/persona-service";
import { AVATAR_COLORS } from "@/lib/constants";
import { handler, json, readJson } from "@/lib/http";

const body = z.object({
  target_audience: z.string().trim().min(3).max(1000),
  product_description: z.string().trim().min(10).max(3000),
  characteristics: z.string().trim().max(2000).default(""),
  count: z.number().int().min(1).max(6),
});

/** Returns unsaved drafts; the client saves the ones the researcher keeps. */
export const POST = handler(async (req: Request) => {
  const input = body.parse(await readJson(req));
  const profiles = await generateSyntheticUsers(input);
  return json({
    profiles: profiles.map((p, i) => ({ ...p, avatar_color: AVATAR_COLORS[i % AVATAR_COLORS.length], source: "ai_generated" })),
  });
});
