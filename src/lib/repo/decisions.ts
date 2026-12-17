import "server-only";
import type { z } from "zod";
import type { Session } from "@/lib/auth";
import { must } from "@/lib/db/util";
import { InputError } from "@/lib/errors";
import type { Db } from "@/lib/supabase/server";
import type { decisionInput, decisionUpdate } from "@/lib/validation";

export async function listDecisions(db: Db, opts: { projectId?: string } = {}) {
  let q = db
    .from("decision_actions")
    .select("*, projects(name), research_findings(id, title, type, run_id)")
    .order("created_at", { ascending: false });
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  return must(await q, "decisions");
}

async function assertFindingInProject(db: Db, findingId: string | null | undefined, projectId: string) {
  if (!findingId) return;
  const finding = must(await db.from("research_findings").select("project_id").eq("id", findingId).single(), "finding");
  if (finding.project_id !== projectId) throw new InputError("The finding belongs to a different project");
}

export async function createDecision({ db }: Session, input: z.infer<typeof decisionInput>, isDemo = false) {
  await assertFindingInProject(db, input.finding_id, input.project_id);
  return must(await db.from("decision_actions").insert({ ...input, is_demo: isDemo }).select().single(), "decision");
}

export async function updateDecision({ db }: Session, id: string, input: z.infer<typeof decisionUpdate>) {
  if (input.finding_id) {
    const current = must(await db.from("decision_actions").select("project_id").eq("id", id).single(), "decision");
    await assertFindingInProject(db, input.finding_id, current.project_id);
  }
  return must(await db.from("decision_actions").update(input).eq("id", id).select().single(), "decision");
}

export async function deleteDecision({ db }: Session, id: string) {
  must(await db.from("decision_actions").delete().eq("id", id).select("id").single(), "decision");
}
