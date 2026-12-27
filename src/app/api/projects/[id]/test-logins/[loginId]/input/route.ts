import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { sendLiveInput } from "@/lib/repo/test-sessions";
import { liveInput } from "@/lib/validation";

/** Sends a click, typed text, key, scroll or "back" to the login browser. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]/test-logins/[loginId]/input">) => {
  const session = await requireApiSession();
  const { id, loginId } = await ctx.params;
  await sendLiveInput(session, id, loginId, liveInput.parse(await readJson(req)));
  return json({ ok: true }, 202);
});
