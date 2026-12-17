import { captureScreenshot } from "@/lib/browser/observe";
import { GuardedSession } from "@/lib/browser/session";
import { handler, json, NotFoundError } from "@/lib/http";
import { getProject } from "@/lib/repo/projects";

/** Opens the project's website in a real guarded browser session and returns what it saw. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]/site-check">) => {
  const project = await getProject((await ctx.params).id);
  if (!project?.application) throw new NotFoundError("Project or website not found");
  const app = project.application;
  let session: GuardedSession | null = null;
  try {
    session = await GuardedSession.create(app.allowed_domains);
    const response = await session.goto(app.base_url);
    await session.settle();
    const shot = await captureScreenshot(session.page);
    return json({
      ok: Boolean(response && response.status() < 400),
      status: response?.status() ?? null,
      final_url: session.page.url(),
      title: await session.page.title(),
      screenshot: `data:image/jpeg;base64,${shot.toString("base64")}`,
      blocked_requests: session.events.filter((e) => e.kind.startsWith("blocked")).map((e) => e.detail),
    });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message.split("\n")[0] : "Browser check failed" });
  } finally {
    await session?.close();
  }
});
