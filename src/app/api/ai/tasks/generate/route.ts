import { z } from "zod";
import { generateTasks } from "@/lib/ai/task-service";
import { handler, json, NotFoundError, readJson } from "@/lib/http";
import { getProject } from "@/lib/repo/projects";

const body = z.object({
  project_id: z.uuid(),
  objective: z.string().max(2000).default(""),
  existing_tasks: z.array(z.string().max(200)).max(10).default([]),
  count: z.number().int().min(1).max(6).default(4),
});

export const POST = handler(async (req: Request) => {
  const input = body.parse(await readJson(req));
  const project = await getProject(input.project_id);
  if (!project) throw new NotFoundError("Project not found");
  const tasks = await generateTasks({
    projectName: project.project.name,
    productDescription: project.project.description,
    baseUrl: project.application?.base_url ?? "",
    objective: input.objective,
    existingTasks: input.existing_tasks,
    count: input.count,
  });
  return json({ tasks });
});
