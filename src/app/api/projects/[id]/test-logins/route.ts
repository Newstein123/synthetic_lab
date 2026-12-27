import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { handler, json, readJson } from "@/lib/http";
import { listTestLogins, MAX_TEST_LOGINS, requestRecording, uploadTestSession } from "@/lib/repo/test-sessions";
import { readSessionFile } from "./session-file";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins">) => {
  const { db } = await requireApiSession();
  return json({ logins: await listTestLogins(db, (await ctx.params).id), recording: config.loginRecording, max: MAX_TEST_LOGINS });
});

const recordBody = z.object({ label: z.string().max(100) });

/**
 * Adds a named login: JSON { label } opens a login browser on a worker (202), or a multipart
 * form with "label" and a Playwright storage-state "file" (max 1 MB) saves an uploaded one (201).
 */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const { fields, state } = await readSessionFile(req);
    return json({ login: await uploadTestSession(session, id, { label: fields.get("label")?.toString() ?? "" }, state) }, 201);
  }
  const { label } = recordBody.parse(await readJson(req));
  return json({ login: await requestRecording(session, id, { label }) }, 202);
});
