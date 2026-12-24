import { generatePersonas } from "@/lib/ai/persona-generator";
import { requireApiSession } from "@/lib/auth";
import { handler, json, readJson } from "@/lib/http";
import { aiRateLimit } from "@/lib/rate-limit";
import { assertWithinAiBudget, enterAiUsage } from "@/lib/ai/usage";
import { findSimilarPersonas } from "@/lib/research/diversity";
import { getProject } from "@/lib/repo/projects";
import { listPersonas } from "@/lib/repo/personas";
import { toProfile, type ResearchLanguage } from "@/lib/domain";
import { personaGenerateInput } from "@/lib/validation";

/** Returns drafts for review; nothing is saved until the researcher confirms. */
export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  await aiRateLimit(session.db);
  await assertWithinAiBudget(session.db);
  enterAiUsage({ ownerId: session.userId });
  const input = personaGenerateInput.parse(await readJson(req));
  const [project, existing] = await Promise.all([
    getProject(session.db, input.project_id),
    listPersonas(session.db, { projectId: input.project_id }),
  ]);
  const result = await generatePersonas({
    count: input.count,
    target_audience: input.target_audience,
    industry: input.industry,
    market: input.market,
    context: input.context,
    product: project,
    existing: existing.map((p) => ({ name: p.name, occupation: p.occupation })),
    language: project.research_language as ResearchLanguage,
  });
  // Warn about drafts that overlap with personas the project already has.
  const all = [...existing.map(toProfile), ...result.data];
  const overlaps = findSimilarPersonas(all)
    .filter((p) => p.b >= existing.length && p.a < existing.length)
    .map((p) => ({ draft: p.b - existing.length, existing: all[p.a].name, reason: p.reason }));
  return json({ drafts: result.data, overlaps, model: result.model, provider: result.provider, prompt_version: result.promptVersion });
});
