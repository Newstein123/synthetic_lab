import type { NextRequest } from "next/server";
import { handler, json, readJson } from "@/lib/http";
import { createScenario, listScenarios } from "@/lib/repo/scenarios";
import { scenarioInput } from "@/lib/validation";

export const GET = handler(async (req: NextRequest) => {
  const projectId = req.nextUrl.searchParams.get("projectId") ?? undefined;
  return json(await listScenarios({ projectId }));
});

export const POST = handler(async (req: Request) => {
  return json(await createScenario(scenarioInput.parse(await readJson(req))), 201);
});
