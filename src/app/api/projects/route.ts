import { handler, json, readJson } from "@/lib/http";
import { createProject, listProjects } from "@/lib/repo/projects";
import { projectInput } from "@/lib/validation";

export const GET = handler(async () => json(await listProjects()));

export const POST = handler(async (req: Request) => {
  const input = projectInput.parse(await readJson(req));
  return json(await createProject(input), 201);
});
