import { requireApiSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { InputError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { getTestSession, revokeTestSession, uploadTestSession } from "@/lib/repo/test-sessions";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-session">) => {
  const { db } = await requireApiSession();
  return json({ session: await getTestSession(db, (await ctx.params).id), recording: config.loginRecording });
});

/** Uploads a Playwright storage-state file (multipart field "file", max 1 MB). */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-session">) => {
  const session = await requireApiSession();
  const form = await req.formData().catch(() => {
    throw new InputError("Expected a multipart form with a JSON file");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new InputError("Choose a storage-state JSON file");
  if (file.size > 1024 * 1024) throw new InputError("The file must be 1 MB or smaller");
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new InputError("The file is not valid JSON");
  }
  return json({ session: await uploadTestSession(session, (await ctx.params).id, parsed) }, 201);
});

/** Revokes the saved login: the encrypted session is deleted. */
export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-session">) => {
  const session = await requireApiSession();
  await revokeTestSession(session, (await ctx.params).id);
  return json({ ok: true });
});
