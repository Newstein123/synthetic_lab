import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { createProject } from "@/lib/repo/projects";
import { projectInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  const project = await createProject(session, projectInput.parse(await readJson(req)));
  return json({ project }, 201);
});
