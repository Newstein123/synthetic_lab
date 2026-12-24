import "server-only";
import { randomBytes } from "node:crypto";
import type { z } from "zod";
import type { Session } from "@/lib/auth";
import { must } from "@/lib/db/util";
import { InputError } from "@/lib/errors";
import { preflightStartUrl } from "@/lib/security/preflight";
import { checkUrl } from "@/lib/security/url-guard";
import type { Db } from "@/lib/supabase/server";
import type { projectInput, projectUpdate } from "@/lib/validation";
import { removeStimuliFiles } from "./stimuli";

export async function listProjects(db: Db, opts: { includeArchived?: boolean } = {}) {
  let q = db.from("projects").select("*").order("created_at", { ascending: false });
  if (!opts.includeArchived) q = q.eq("status", "active");
  return must(await q, "projects");
}

export async function getProject(db: Db, id: string) {
  return must(await db.from("projects").select("*").eq("id", id).single(), "project");
}

export async function createProject({ db }: Session, input: z.infer<typeof projectInput>, isDemo = false) {
  return must(await db.from("projects").insert({ ...input, is_demo: isDemo }).select().single(), "project");
}

export async function updateProject({ db }: Session, id: string, input: z.infer<typeof projectUpdate>) {
  return must(await db.from("projects").update(input).eq("id", id).select().single(), "project");
}

export async function deleteProject({ db }: Session, id: string) {
  await removeStimuliFiles(db, { projectId: id });
  must(await db.from("projects").delete().eq("id", id).select("id").single(), "project");
}

/** Counts shown on the project workspace header. */
export async function projectCounts(db: Db, projectId: string) {
  const count = async (table: "synthetic_users" | "research_experiments" | "simulation_runs" | "research_reports" | "decision_actions") => {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("project_id", projectId);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [personas, experiments, runs, reports, decisions] = await Promise.all([
    count("synthetic_users"),
    count("research_experiments"),
    count("simulation_runs"),
    count("research_reports"),
    count("decision_actions"),
  ]);
  return { personas, experiments, runs, reports, decisions };
}

/**
 * Saves the website a project may run usability tests against. The URL and
 * every allowed domain go through the same network guard the browser uses.
 */
export async function setTestTarget(
  { db, email }: Session,
  id: string,
  input: { test_url: string; test_allowed_domains: string[]; test_authorization_note: string },
) {
  const domains = [...new Set(input.test_allowed_domains.map((d) => d.trim().toLowerCase().replace(/^\*\./, "").replace(/\.$/, "")).filter(Boolean))];
  const verdict = await checkUrl(input.test_url, { allowedDomains: domains });
  if (!verdict.ok) throw new InputError(`This website cannot be tested: ${verdict.reason}`);
  const current = must(await db.from("projects").select("test_access_token").eq("id", id).single(), "project");
  const accessToken = current.test_access_token ?? newAccessToken();
  const preflight = await preflightStartUrl(verdict.url.toString(), domains, { accessToken });
  // A site behind bot protection is still saved, so the owner can see the access header and let the tester in.
  if (!preflight.ok && preflight.kind !== "bot_protection") throw new InputError(preflight.reason);
  const project = must(
    await db
      .from("projects")
      .update({
        test_url: verdict.url.toString(),
        test_allowed_domains: domains,
        test_authorized_at: new Date().toISOString(),
        test_authorization_note: input.test_authorization_note || `Confirmed by ${email}`,
        test_access_token: accessToken,
      })
      .eq("id", id)
      .select()
      .single(),
    "project",
  );
  return { project, warning: preflight.ok ? null : preflight.reason };
}

/** A random value for the X-SyntheticLab-Access header (URL-safe, 32 characters). */
function newAccessToken() {
  return randomBytes(24).toString("base64url");
}

/** Owner settings for testing their own site: a new access header value, and pre-approved risky clicks. */
export async function updateTestAccess({ db }: Session, id: string, input: { rotate_access_token?: boolean; auto_approve?: boolean }) {
  const patch: { test_access_token?: string; test_auto_approve?: boolean } = {};
  if (input.rotate_access_token) patch.test_access_token = newAccessToken();
  if (input.auto_approve !== undefined) patch.test_auto_approve = input.auto_approve;
  return must(await db.from("projects").update(patch).eq("id", id).not("test_url", "is", null).select().single(), "project");
}

export async function clearTestTarget({ db }: Session, id: string) {
  return must(
    await db
      .from("projects")
      .update({ test_url: null, test_allowed_domains: [], test_authorized_at: null, test_authorization_note: "" })
      .eq("id", id)
      .select()
      .single(),
    "project",
  );
}
