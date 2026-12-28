import "server-only";
import type { z } from "zod";
import type { Session } from "@/lib/auth";
import { maybe, must } from "@/lib/db/util";
import { ConflictError, InputError, LimitError } from "@/lib/errors";
import type { LinkCheckResults } from "@/lib/browser/link-utils";
import { checkUrl } from "@/lib/security/url-guard";
import { adminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";
import type { linkCheckInput } from "@/lib/validation";
import { getTestSession, isUsable } from "./test-sessions";

/*
 * Link checks: the worker crawls the project's authorized website and reports broken links
 * (see browser/link-checker). Starting one only queues it; the worker re-checks everything.
 */

const MAX_ACTIVE_PER_ACCOUNT = 2;
const LIST_COLUMNS =
  "id, project_id, check_number, status, start_url, login_label, max_pages, pages_checked, links_checked, broken_count, stop_reason, error, created_at, started_at, finished_at, projects(id, name)";

export async function listLinkChecks(db: Db, opts: { projectId?: string; limit?: number } = {}) {
  let q = db.from("link_checks").select(LIST_COLUMNS).order("created_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  return must(await q, "link checks");
}
export type LinkCheckListItem = Awaited<ReturnType<typeof listLinkChecks>>[number];

export async function getLinkCheck(db: Db, id: string) {
  const row = must(await db.from("link_checks").select(`${LIST_COLUMNS}, session_id, cancel_requested, results`).eq("id", id).single(), "link check");
  return { ...row, results: (row.results ?? null) as LinkCheckResults | null };
}
export type LinkCheckDetail = Awaited<ReturnType<typeof getLinkCheck>>;

export async function startLinkCheck(session: Session, projectId: string, input: z.infer<typeof linkCheckInput>) {
  const { db } = session;
  const project = must(
    await db.from("projects").select("id, test_url, test_allowed_domains, test_authorized_at").eq("id", projectId).single(),
    "project",
  );
  if (!project.test_url || !project.test_authorized_at || !project.test_allowed_domains.length) {
    throw new InputError("Set the project's authorized test website before checking links.");
  }
  const start = await checkUrl(input.start_url || project.test_url, { allowedDomains: project.test_allowed_domains });
  if (!start.ok) throw new InputError(`The start address can't be used: ${start.reason}`);

  let loginLabel: string | null = null;
  if (input.login_id) {
    const login = await getTestSession(db, projectId, input.login_id);
    if (!login) throw new InputError("That saved test login doesn't exist.");
    if (!isUsable(login)) throw new InputError(`The saved test login "${login.label}" is not ready or has expired. Record it again.`);
    loginLabel = login.label;
  }

  const { data: active } = await db.from("link_checks").select("project_id").in("status", ["queued", "running"]);
  if (active?.some((c) => c.project_id === projectId)) throw new ConflictError("A link check is already running for this project.");
  if ((active?.length ?? 0) >= MAX_ACTIVE_PER_ACCOUNT) {
    throw new LimitError(`At most ${MAX_ACTIVE_PER_ACCOUNT} link checks can run at once. Wait for one to finish.`);
  }

  const last = maybe(
    await db.from("link_checks").select("check_number").eq("project_id", projectId).order("check_number", { ascending: false }).limit(1).maybeSingle(),
    "link checks",
  );
  const insert = await db
    .from("link_checks")
    .insert({
      project_id: projectId,
      check_number: (last?.check_number ?? 0) + 1,
      start_url: start.url.toString(),
      session_id: input.login_id,
      login_label: loginLabel,
      max_pages: input.max_pages,
    })
    .select("id")
    .single();
  if (insert.error?.code === "23505") throw new ConflictError("A link check was just started. Refresh the page.");
  return must(insert, "link check");
}

export async function cancelLinkCheck(session: Session, id: string) {
  const { db, userId } = session;
  const row = must(await db.from("link_checks").select("id, status").eq("id", id).single(), "link check");
  if (row.status !== "queued" && row.status !== "running") return;
  must(await db.from("link_checks").update({ cancel_requested: true }).eq("id", id).select("id").single(), "link check");
  // A queued check has no worker to notice the request yet, so it ends now.
  await adminClient()
    .from("link_checks")
    .update({ status: "cancelled", stop_reason: "cancelled", finished_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", userId)
    .eq("status", "queued");
}

export async function deleteLinkCheck(session: Session, id: string) {
  const { db } = session;
  const row = must(await db.from("link_checks").select("status").eq("id", id).single(), "link check");
  if (row.status === "running") throw new ConflictError("Cancel the link check before deleting it.");
  must(await db.from("link_checks").delete().eq("id", id).select("id").single(), "link check");
}
