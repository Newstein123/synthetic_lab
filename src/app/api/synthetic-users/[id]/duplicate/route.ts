import { handler, json, NotFoundError } from "@/lib/http";
import { duplicateSyntheticUser } from "@/lib/repo/synthetic-users";

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/synthetic-users/[id]/duplicate">) => {
  const row = await duplicateSyntheticUser((await ctx.params).id);
  if (!row) throw new NotFoundError("Synthetic user not found");
  return json(row, 201);
});
