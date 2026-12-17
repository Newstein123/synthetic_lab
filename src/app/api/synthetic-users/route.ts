import type { NextRequest } from "next/server";
import { z } from "zod";
import { handler, json, readJson } from "@/lib/http";
import { createSyntheticUsers, listSyntheticUsers } from "@/lib/repo/synthetic-users";
import { syntheticUserInput } from "@/lib/validation";

export const GET = handler(async (req: NextRequest) => {
  const projectId = req.nextUrl.searchParams.get("projectId") ?? undefined;
  return json(await listSyntheticUsers({ projectId }));
});

/** Accepts a single profile or { profiles: [...] } (used to save AI-generated drafts). */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req);
  const inputs = Array.isArray(body?.profiles)
    ? z.array(syntheticUserInput).min(1).max(10).parse(body.profiles)
    : [syntheticUserInput.parse(body)];
  const rows = await createSyntheticUsers(inputs);
  return json(Array.isArray(body?.profiles) ? rows : rows[0], 201);
});
