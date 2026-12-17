import { handler, json, NotFoundError, readJson } from "@/lib/http";
import { deleteProject, getProject, updateProject } from "@/lib/repo/projects";
import { projectUpdate } from "@/lib/validation";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const project = await getProject((await ctx.params).id);
  if (!project) throw new NotFoundError("Project not found");
  return json(project);
});

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const input = projectUpdate.parse(await readJson(req));
  const project = await updateProject((await ctx.params).id, input);
  if (!project) throw new NotFoundError("Project not found");
  return json(project);
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  if (!(await deleteProject((await ctx.params).id))) throw new NotFoundError("Project not found");
  return json({ ok: true });
});
