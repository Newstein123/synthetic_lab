import "server-only";
import type { z } from "zod";
import type { Session } from "@/lib/auth";
import { config } from "@/lib/config";
import { must } from "@/lib/db/util";
import { offeredExperimentTypes, type ExperimentType } from "@/lib/domain";
import { ConflictError, InputError } from "@/lib/errors";
import type { Db } from "@/lib/supabase/server";
import type { experimentInput, experimentUpdate } from "@/lib/validation";
import { copyStimuli, removeStimuliFiles } from "./stimuli";

export async function listExperiments(db: Db, opts: { projectId?: string } = {}) {
  let q = db
    .from("research_experiments")
    .select("*, projects(name), experiment_questions(count), experiment_participants(count), simulation_runs(id, status, run_number, created_at)")
    .order("created_at", { ascending: false });
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  return must(await q, "experiments");
}

export async function getExperiment(db: Db, id: string) {
  const [experiment, questions, participants, runs] = await Promise.all([
    db.from("research_experiments").select("*, projects(*)").eq("id", id).single(),
    db.from("experiment_questions").select("*").eq("experiment_id", id).order("position"),
    db.from("experiment_participants").select("synthetic_user_id").eq("experiment_id", id),
    db.from("simulation_runs").select("*").eq("experiment_id", id).order("run_number", { ascending: false }),
  ]);
  return {
    experiment: must(experiment, "experiment"),
    questions: must(questions, "questions"),
    participantIds: must(participants, "participants").map((p) => p.synthetic_user_id),
    runs: must(runs, "runs"),
  };
}

async function hasRuns(db: Db, experimentId: string) {
  const { count } = await db.from("simulation_runs").select("id", { count: "exact", head: true }).eq("experiment_id", experimentId);
  return (count ?? 0) > 0;
}

async function assertParticipantsInProject(db: Db, projectId: string, ids: string[]) {
  if (!ids.length) return;
  const rows = must(await db.from("synthetic_users").select("id").eq("project_id", projectId).in("id", ids), "personas");
  if (rows.length !== new Set(ids).size) throw new InputError("Participants must be synthetic users of this project");
}

async function assertLoginInProject(db: Db, projectId: string, loginId: string | null | undefined) {
  if (!loginId) return;
  const row = await db.from("test_sessions").select("id").eq("project_id", projectId).eq("id", loginId).maybeSingle();
  if (!row.data) throw new InputError("The chosen test login doesn't belong to this project.");
}

async function replaceQuestions(db: Db, experimentId: string, questions: string[], criteria: string[] = []) {
  must(await db.from("experiment_questions").delete().eq("experiment_id", experimentId).select("id"), "questions");
  must(
    await db
      .from("experiment_questions")
      .insert(questions.map((text, position) => ({ experiment_id: experimentId, position, text, success_criteria: criteria[position]?.trim() || null })))
      .select("id"),
    "questions",
  );
}

async function replaceParticipants(db: Db, experimentId: string, ids: string[]) {
  must(await db.from("experiment_participants").delete().eq("experiment_id", experimentId).select("id"), "participants");
  if (!ids.length) return;
  must(
    await db
      .from("experiment_participants")
      .insert([...new Set(ids)].map((synthetic_user_id) => ({ experiment_id: experimentId, synthetic_user_id })))
      .select("id"),
    "participants",
  );
}

export async function createExperiment({ db }: Session, input: z.infer<typeof experimentInput>, isDemo = false) {
  const { questions, participant_ids, success_criteria, ...fields } = input;
  await assertParticipantsInProject(db, input.project_id, participant_ids);
  await assertLoginInProject(db, input.project_id, input.test_session_id);
  const experiment = must(await db.from("research_experiments").insert({ ...fields, is_demo: isDemo }).select().single(), "experiment");
  await replaceQuestions(db, experiment.id, questions, success_criteria);
  await replaceParticipants(db, experiment.id, participant_ids);
  return experiment;
}

/** New experiments use an offered type; an existing one may keep its own (see offeredExperimentTypes). */
export function assertTypeOffered(type: ExperimentType, current?: ExperimentType) {
  if (!offeredExperimentTypes(config.researchTypes, current).includes(type)) {
    throw new InputError("Only usability tests of a live website can be created.");
  }
}

/** Experiments are editable until they have been run; after that, duplicate to change them. */
export async function updateExperiment({ db }: Session, id: string, input: z.infer<typeof experimentUpdate>) {
  if (await hasRuns(db, id)) {
    throw new ConflictError("This experiment has already been run. Duplicate it to make changes, so past runs stay reproducible.");
  }
  const { questions, participant_ids, success_criteria, ...fields } = input;
  if (input.type || input.test_session_id) {
    const current = must(await db.from("research_experiments").select("type, project_id").eq("id", id).single(), "experiment");
    if (input.type) assertTypeOffered(input.type, current.type as ExperimentType);
    await assertLoginInProject(db, current.project_id, input.test_session_id);
  }
  const experiment = must(await db.from("research_experiments").update(fields).eq("id", id).select().single(), "experiment");
  if (questions) await replaceQuestions(db, id, questions, success_criteria);
  if (participant_ids) {
    await assertParticipantsInProject(db, experiment.project_id, participant_ids);
    await replaceParticipants(db, id, participant_ids);
  }
  return experiment;
}

export async function duplicateExperiment(session: Session, id: string) {
  const { experiment, questions, participantIds } = await getExperiment(session.db, id);
  const copy = await createExperiment(session, {
    project_id: experiment.project_id,
    name: `${experiment.name} (copy)`.slice(0, 160),
    type: experiment.type as z.infer<typeof experimentInput>["type"],
    objective: experiment.objective,
    hypothesis: experiment.hypothesis,
    additional_context: experiment.additional_context,
    evaluation_criteria: experiment.evaluation_criteria,
    questions: questions.map((q) => q.text),
    success_criteria: questions.map((q) => q.success_criteria ?? ""),
    max_steps_per_task: experiment.max_steps_per_task,
    use_test_session: experiment.use_test_session,
    test_session_id: experiment.test_session_id,
    participant_ids: participantIds,
  });
  await copyStimuli(session, id, copy.id);
  return copy;
}

export async function deleteExperiment({ db }: Session, id: string) {
  await removeStimuliFiles(db, { experimentId: id });
  must(await db.from("research_experiments").delete().eq("id", id).select("id").single(), "experiment");
}
