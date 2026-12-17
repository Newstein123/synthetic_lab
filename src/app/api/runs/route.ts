import type { NextRequest } from "next/server";
import { z } from "zod";
import { handler, json, readJson } from "@/lib/http";
import { listRuns } from "@/lib/repo/runs";
import { startRun } from "@/lib/runner/engine";

export const GET = handler(async (req: NextRequest) => {
  const projectId = req.nextUrl.searchParams.get("projectId") ?? undefined;
  return json(await listRuns({ projectId }));
});

export const POST = handler(async (req: Request) => {
  const { scenario_id } = z.object({ scenario_id: z.uuid() }).parse(await readJson(req));
  return json(await startRun(scenario_id), 202);
});
