import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { deleteProject, updateProject } from "@/lib/repo/projects";
import { projectUpdate } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const session = await requireApiSession();
  const { id } = await ctx.params;
  const project = await updateProject(session, id, projectUpdate.parse(await readJson(req)));
  return json({ project });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const session = await requireApiSession();
  await deleteProject(session, (await ctx.params).id);
  return json({ ok: true });
});
