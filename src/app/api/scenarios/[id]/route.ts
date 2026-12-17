import { handler, json, NotFoundError, readJson } from "@/lib/http";
import { deleteScenario, getScenarioDetail, updateScenario } from "@/lib/repo/scenarios";
import { scenarioUpdate } from "@/lib/validation";

type Ctx = RouteContext<"/api/scenarios/[id]">;

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const detail = await getScenarioDetail((await ctx.params).id);
  if (!detail) throw new NotFoundError("Scenario not found");
  return json(detail);
});

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const row = await updateScenario((await ctx.params).id, scenarioUpdate.parse(await readJson(req)));
  if (!row) throw new NotFoundError("Scenario not found");
  return json(row);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  if (!(await deleteScenario((await ctx.params).id))) throw new NotFoundError("Scenario not found");
  return json({ ok: true });
});
