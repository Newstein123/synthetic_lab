import { regeneratePersona } from "@/lib/ai/persona-generator";
import { requireApiSession } from "@/lib/auth";
import { toProfile, type ResearchLanguage } from "@/lib/domain";
import { handler, json, readJson } from "@/lib/http";
import { aiRateLimit } from "@/lib/rate-limit";
import { assertWithinAiBudget, enterAiUsage } from "@/lib/ai/usage";
import { getProject } from "@/lib/repo/projects";
import { getPersona, listPersonas } from "@/lib/repo/personas";
import { personaRegenerateInput } from "@/lib/validation";

/**
 * Drafts a regenerated version of a profile. Nothing is saved: the researcher
 * reviews the draft and saves it explicitly, which creates a new version.
 */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/synthetic-users/[id]/regenerate">) => {
  const session = await requireApiSession();
  await aiRateLimit(session.db);
  await assertWithinAiBudget(session.db);
  enterAiUsage({ ownerId: session.userId });
  const { id } = await ctx.params;
  const { instruction } = personaRegenerateInput.parse(await readJson(req));
  const persona = await getPersona(session.db, id);
  const [project, others] = await Promise.all([
    getProject(session.db, persona.project_id),
    listPersonas(session.db, { projectId: persona.project_id }),
  ]);
  const result = await regeneratePersona({
    current: toProfile(persona),
    instruction,
    product: project,
    others: others.filter((o) => o.id !== id).map((o) => ({ name: o.name, occupation: o.occupation })),
    language: project.research_language as ResearchLanguage,
  });
  return json({ draft: result.data, model: result.model, prompt_version: result.promptVersion, provider: result.provider });
});
