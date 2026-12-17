import { handler, json, NotFoundError, readJson } from "@/lib/http";
import { deleteSyntheticUser, getSyntheticUser, updateSyntheticUser } from "@/lib/repo/synthetic-users";
import { syntheticUserUpdate } from "@/lib/validation";

type Ctx = RouteContext<"/api/synthetic-users/[id]">;

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const row = await getSyntheticUser((await ctx.params).id);
  if (!row) throw new NotFoundError("Synthetic user not found");
  return json(row);
});

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const row = await updateSyntheticUser((await ctx.params).id, syntheticUserUpdate.parse(await readJson(req)));
  if (!row) throw new NotFoundError("Synthetic user not found");
  return json(row);
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  if (!(await deleteSyntheticUser((await ctx.params).id))) throw new NotFoundError("Synthetic user not found");
  return json({ ok: true });
});
