import { db, newId, now } from "@/lib/db";
import type { TestTaskRow } from "@/lib/db/types";
import type { z } from "zod";
import type { ScenarioInput, scenarioUpdate, TaskInput } from "@/lib/validation";

export async function listScenarios(filter: { projectId?: string } = {}) {
  const store = await db();
  const [scenarios, tasks, assignments, projects, runs] = await Promise.all([
    store.list(
      "test_scenarios",
      filter.projectId ? { project_id: filter.projectId } : undefined,
      { orderBy: "created_at", ascending: false },
    ),
    store.list("test_tasks"),
    store.list("scenario_synthetic_users"),
    store.list("projects"),
    store.list("test_runs"),
  ]);
  return scenarios.map((s) => ({
    ...s,
    project: projects.find((p) => p.id === s.project_id) ?? null,
    task_count: tasks.filter((t) => t.scenario_id === s.id).length,
    synthetic_user_count: assignments.filter((a) => a.scenario_id === s.id).length,
    run_count: runs.filter((r) => r.scenario_id === s.id).length,
  }));
}

export async function getScenarioDetail(id: string) {
  const store = await db();
  const scenario = await store.get("test_scenarios", id);
  if (!scenario) return null;
  const [tasks, assignments, project, application] = await Promise.all([
    store.list("test_tasks", { scenario_id: id }, { orderBy: "position" }),
    store.list("scenario_synthetic_users", { scenario_id: id }),
    store.get("projects", scenario.project_id),
    scenario.application_id ? store.get("applications", scenario.application_id) : null,
  ]);
  const ids = assignments.map((a) => a.synthetic_user_id);
  const syntheticUsers = ids.length ? await store.list("synthetic_users", { id: ids }) : [];
  return { scenario, tasks, syntheticUsers, project, application };
}

async function replaceTasks(scenarioId: string, tasks: TaskInput[]) {
  const store = await db();
  const existing = await store.list("test_tasks", { scenario_id: scenarioId });
  const keepIds = new Set(tasks.map((t) => t.id).filter(Boolean));
  const toRemove = existing.filter((t) => !keepIds.has(t.id)).map((t) => t.id);
  if (toRemove.length) await store.remove("test_tasks", { id: toRemove });
  const ts = now();
  for (const [position, task] of tasks.entries()) {
    const current = task.id ? existing.find((t) => t.id === task.id) : undefined;
    if (current) {
      await store.update("test_tasks", current.id, {
        position,
        title: task.title,
        instructions: task.instructions,
        success_criteria: task.success_criteria,
        updated_at: ts,
      });
    } else {
      const row: TestTaskRow = {
        id: newId(),
        scenario_id: scenarioId,
        position,
        title: task.title,
        instructions: task.instructions,
        success_criteria: task.success_criteria,
        created_at: ts,
        updated_at: ts,
      };
      await store.insert("test_tasks", [row]);
    }
  }
}

async function replaceAssignments(scenarioId: string, syntheticUserIds: string[]) {
  const store = await db();
  await store.remove("scenario_synthetic_users", { scenario_id: scenarioId });
  const unique = [...new Set(syntheticUserIds)];
  const ts = now();
  await store.insert(
    "scenario_synthetic_users",
    unique.map((synthetic_user_id) => ({
      id: newId(),
      scenario_id: scenarioId,
      synthetic_user_id,
      created_at: ts,
    })),
  );
}

export async function createScenario(input: ScenarioInput) {
  const store = await db();
  const project = await store.get("projects", input.project_id);
  if (!project) throw new Error("Project not found");
  const applicationId =
    input.application_id ??
    (await store.list("applications", { project_id: project.id }))[0]?.id ??
    null;
  const ts = now();
  const [scenario] = await store.insert("test_scenarios", [
    {
      id: newId(),
      project_id: input.project_id,
      application_id: applicationId,
      name: input.name,
      objective: input.objective,
      max_steps_per_task: input.max_steps_per_task,
      is_demo: false,
      created_at: ts,
      updated_at: ts,
    },
  ]);
  await replaceTasks(scenario.id, input.tasks);
  await replaceAssignments(scenario.id, input.synthetic_user_ids);
  return scenario;
}

export async function updateScenario(id: string, input: z.infer<typeof scenarioUpdate>) {
  const store = await db();
  const { tasks, synthetic_user_ids, ...fields } = input;
  const scenario = await store.update("test_scenarios", id, { ...fields, updated_at: now() });
  if (!scenario) return null;
  if (tasks) await replaceTasks(id, tasks);
  if (synthetic_user_ids) await replaceAssignments(id, synthetic_user_ids);
  return scenario;
}

export async function deleteScenario(id: string) {
  const store = await db();
  const { deleteRunCascade } = await import("./runs");
  for (const run of await store.list("test_runs", { scenario_id: id })) await deleteRunCascade(run.id);
  await store.remove("test_tasks", { scenario_id: id });
  await store.remove("scenario_synthetic_users", { scenario_id: id });
  return (await store.remove("test_scenarios", { id })) > 0;
}
