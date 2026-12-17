import { db, newId, now } from "@/lib/db";
import type { ApplicationRow, ProjectRow, UserRow } from "@/lib/db/types";
import { checkUrl, defaultAllowedDomains } from "@/lib/security/url-guard";
import type { z } from "zod";
import type { applicationInput, ProjectInput, projectUpdate } from "@/lib/validation";
import { InputError } from "@/lib/errors";
import { deleteRunCascade } from "./runs";

export async function getCurrentUser(): Promise<UserRow> {
  // Prototype: single workspace owner. Replace with Supabase Auth in production.
  const store = await db();
  const [user] = await store.list("users", undefined, { orderBy: "created_at", limit: 1 });
  return user;
}

export async function listProjects() {
  const store = await db();
  const [projects, apps, scenarios, runs, users] = await Promise.all([
    store.list("projects", undefined, { orderBy: "created_at", ascending: false }),
    store.list("applications"),
    store.list("test_scenarios"),
    store.list("test_runs"),
    store.list("synthetic_users"),
  ]);
  return projects.map((p) => ({
    ...p,
    application: apps.find((a) => a.project_id === p.id) ?? null,
    scenario_count: scenarios.filter((s) => s.project_id === p.id).length,
    run_count: runs.filter((r) => r.project_id === p.id).length,
    synthetic_user_count: users.filter((u) => u.project_id === p.id).length,
    last_run_at:
      runs
        .filter((r) => r.project_id === p.id)
        .map((r) => r.created_at)
        .sort()
        .at(-1) ?? null,
  }));
}

export async function getProject(id: string) {
  const store = await db();
  const project = await store.get("projects", id);
  if (!project) return null;
  const [applications, scenarios, runs, syntheticUsers] = await Promise.all([
    store.list("applications", { project_id: id }),
    store.list("test_scenarios", { project_id: id }, { orderBy: "created_at" }),
    store.list("test_runs", { project_id: id }, { orderBy: "created_at", ascending: false }),
    store.list("synthetic_users", { project_id: id }, { orderBy: "created_at" }),
  ]);
  return { project, application: applications[0] ?? null, scenarios, runs, syntheticUsers };
}

async function validateApplication(input: z.infer<typeof applicationInput>) {
  const allowed = input.allowed_domains?.length
    ? input.allowed_domains
    : defaultAllowedDomains(input.base_url);
  const result = await checkUrl(input.base_url, { allowedDomains: allowed });
  if (!result.ok) throw new InputError(`Website rejected: ${result.reason}`);
  return allowed.map((d) => d.toLowerCase());
}

export async function createProject(input: ProjectInput) {
  const store = await db();
  const user = await getCurrentUser();
  const allowed = await validateApplication(input.application);
  const ts = now();
  const project: ProjectRow = {
    id: newId(),
    owner_id: user.id,
    name: input.name,
    description: input.description,
    status: "active",
    is_demo: false,
    created_at: ts,
    updated_at: ts,
  };
  const app: ApplicationRow = {
    id: newId(),
    project_id: project.id,
    name: input.application.name,
    base_url: input.application.base_url,
    allowed_domains: allowed,
    authorization_confirmed: true,
    authorized_by: input.application.authorized_by || user.name,
    test_account_notes: input.application.test_account_notes,
    created_at: ts,
    updated_at: ts,
  };
  await store.insert("projects", [project]);
  await store.insert("applications", [app]);
  return project;
}

export async function updateProject(id: string, input: z.infer<typeof projectUpdate>) {
  const store = await db();
  const existing = await store.get("projects", id);
  if (!existing) return null;
  const { application, ...fields } = input;
  const project = await store.update("projects", id, { ...fields, updated_at: now() });
  if (application) {
    const allowed = await validateApplication(application);
    const [app] = await store.list("applications", { project_id: id });
    const patch = {
      name: application.name,
      base_url: application.base_url,
      allowed_domains: allowed,
      authorization_confirmed: true,
      authorized_by: application.authorized_by || app?.authorized_by || "",
      test_account_notes: application.test_account_notes,
      updated_at: now(),
    };
    if (app) await store.update("applications", app.id, patch);
    else
      await store.insert("applications", [
        { id: newId(), project_id: id, created_at: now(), ...patch },
      ]);
  }
  return project;
}

export async function deleteProject(id: string) {
  const store = await db();
  const runs = await store.list("test_runs", { project_id: id });
  for (const run of runs) await deleteRunCascade(run.id);
  const scenarios = await store.list("test_scenarios", { project_id: id });
  const scenarioIds = scenarios.map((s) => s.id);
  if (scenarioIds.length) {
    await store.remove("test_tasks", { scenario_id: scenarioIds });
    await store.remove("scenario_synthetic_users", { scenario_id: scenarioIds });
    await store.remove("test_scenarios", { id: scenarioIds });
  }
  const users = await store.list("synthetic_users", { project_id: id });
  if (users.length) {
    await store.remove("scenario_synthetic_users", { synthetic_user_id: users.map((u) => u.id) });
    await store.remove("synthetic_users", { project_id: id });
  }
  await store.remove("applications", { project_id: id });
  return (await store.remove("projects", { id })) > 0;
}
