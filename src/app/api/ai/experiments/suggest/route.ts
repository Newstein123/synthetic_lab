import { suggestExperimentPlan } from "@/lib/ai/experiment-planner";
import { requireApiSession } from "@/lib/auth";
import type { ResearchLanguage } from "@/lib/domain";
import { handler, json, readJson } from "@/lib/http";
import { aiRateLimit } from "@/lib/rate-limit";
import { assertWithinAiBudget, enterAiUsage } from "@/lib/ai/usage";
import { getProject } from "@/lib/repo/projects";
import { questionSuggestInput } from "@/lib/validation";

export const POST = handler(async (req: Request) => {
  const session = await requireApiSession();
  await aiRateLimit(session.db);
  await assertWithinAiBudget(session.db);
  enterAiUsage({ ownerId: session.userId });
  const input = questionSuggestInput.parse(await readJson(req));
  const project = await getProject(session.db, input.project_id);
  const result = await suggestExperimentPlan({ ...input, product: project, language: project.research_language as ResearchLanguage });
  return json({ plan: result.data, model: result.model, provider: result.provider });
});
