import { requireApiSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { getTestSession, revokeTestSession, uploadTestSession } from "@/lib/repo/test-sessions";
import { readSessionFile } from "../session-file";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]">) => {
  const { db } = await requireApiSession();
  const { id, loginId } = await ctx.params;
  const login = await getTestSession(db, id, loginId);
  if (!login) throw new NotFoundError("Test login not found");
  return json({ login });
});

/** Replaces this login with an uploaded Playwright storage-state file (multipart field "file"). */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]">) => {
  const session = await requireApiSession();
  const { id, loginId } = await ctx.params;
  const { state } = await readSessionFile(req);
  return json({ login: await uploadTestSession(session, id, { loginId }, state) }, 201);
});

/** Revokes the saved login: the encrypted session is deleted, and tests using it ask for another. */
export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]">) => {
  const session = await requireApiSession();
  const { id, loginId } = await ctx.params;
  await revokeTestSession(session, id, loginId);
  return json({ ok: true });
});
