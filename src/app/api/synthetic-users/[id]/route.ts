import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deletePersona, getPersona, listSnapshots, updatePersona } from "@/lib/repo/personas";
import { personaInput } from "@/lib/validation";

/** Saves an edited profile. Changes create a new version; past runs keep their snapshot. */
export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/synthetic-users/[id]">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const persona = await updatePersona(session, id, personaInput.parse(await readJson(req)));
  return json({ persona });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/synthetic-users/[id]">) => {
  const session = await requireApiSession();
  await deletePersona(session, (await ctx.params).id);
  return json({ ok: true });
});

/** A profile with its version history (frozen snapshots used by past runs). */
export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/synthetic-users/[id]">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const [persona, snapshots] = await Promise.all([getPersona(session.db, id), listSnapshots(session.db, id)]);
  return json({ persona, snapshots });
});
