import "server-only";
import type { Session } from "@/lib/auth";
import { filterToDomains, storageState } from "@/lib/browser/storage-state";
import { config } from "@/lib/config";
import { maybe, must } from "@/lib/db/util";
import { ConflictError, InputError } from "@/lib/errors";
import { adminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";
import { encryptSession, sessionKeyConfigured } from "@/lib/security/session-crypto";
import type { z } from "zod";
import type { liveInput } from "@/lib/validation";
import { getProject } from "./projects";

// Columns users may read (the encrypted state is never selected through the user client).
const PUBLIC_COLUMNS =
  "id, project_id, status, source, cookie_count, domains, expires_at, recorded_at, error, updated_at, check_status, check_requested_at, checked_at, check_url, check_note, check_frame";

// The recorder heartbeats every second while its window is open (bumping updated_at).
const WINDOW_STALE_MS = 30_000;
// A login check takes two page loads; one still pending after this had no worker to run it.
const CHECK_STALE_MS = 3 * 60_000;

/** Fields that queue a fresh "Check login" and clear the previous result. */
const CHECK_REQUESTED = () => ({
  check_status: "requested",
  check_requested_at: new Date().toISOString(),
  checked_at: null,
  check_url: null,
  check_note: null,
  check_frame: null,
});

export async function getTestSession(db: Db, projectId: string) {
  const row = maybe(await db.from("test_sessions").select(PUBLIC_COLUMNS).eq("project_id", projectId).maybeSingle(), "test session");
  if (!row) return null;
  // A window whose worker stopped (restart, crash) can never be saved; show it as closed instead of waiting forever.
  if ((row.status === "recording" || row.status === "save_requested") && Date.now() - new Date(row.updated_at).getTime() > WINDOW_STALE_MS) {
    return { ...row, status: "failed", error: "The login window was closed because the browser worker stopped. Record the login again.", expired: false };
  }
  if ((row.check_status === "requested" || row.check_status === "running") && Date.now() - new Date(row.check_requested_at ?? 0).getTime() > CHECK_STALE_MS) {
    return { ...row, check_status: "failed", check_note: "no_worker", expired: row.status === "active" && !isUsable(row) };
  }
  return { ...row, expired: row.status === "active" && !isUsable(row) };
}
export type TestSessionView = NonNullable<Awaited<ReturnType<typeof getTestSession>>>;

export function isUsable(s: { status: string; expires_at: string | null } | null) {
  return Boolean(s && s.status === "active" && s.expires_at && new Date(s.expires_at).getTime() > Date.now());
}

async function assertReady(db: Db, projectId: string) {
  if (!sessionKeyConfigured()) {
    throw new InputError("Saved test logins are not configured: set SYNTHETICLAB_SESSION_KEY on the server and the worker.");
  }
  const project = await getProject(db, projectId);
  if (!project.test_url || !project.test_authorized_at) throw new InputError("Set the project's authorized test website first.");
  return project;
}

/** Asks a browser worker to open a login browser that the user controls from the project page. */
export async function requestRecording({ db }: Session, projectId: string) {
  if (!config.loginRecording) {
    throw new InputError("Recording a login is turned off on this server. Upload a session file instead.");
  }
  await assertReady(db, projectId);
  await db.from("test_sessions").delete().eq("project_id", projectId);
  return must(
    await db.from("test_sessions").insert({ project_id: projectId, status: "recording_requested", source: "recorded" }).select(PUBLIC_COLUMNS).single(),
    "test session",
  );
}

/** The user finished signing in: the worker captures the session on its next poll. */
export async function requestSave({ db }: Session, projectId: string) {
  const current = await getTestSession(db, projectId);
  if (current?.status !== "recording") throw new ConflictError("No login window is open for this project.");
  return must(await db.from("test_sessions").update({ status: "save_requested" }).eq("project_id", projectId).select(PUBLIC_COLUMNS).single(), "test session");
}

export async function cancelRecording({ db }: Session, projectId: string) {
  await db
    .from("test_sessions")
    .update({ status: "cancelled", error: "Cancelled by the user." })
    .eq("project_id", projectId)
    .in("status", ["recording_requested", "recording", "save_requested"]);
}

/** Asks a browser worker to open the test website with the saved login and report what it sees. */
export async function requestLoginCheck({ db, userId }: Session, projectId: string) {
  const current = await getTestSession(db, projectId);
  if (!current || current.status !== "active" || current.expired) throw new ConflictError("There is no active saved test login to check.");
  if (current.check_status === "requested" || current.check_status === "running") return current;
  // Users can't write the check columns; ownership was confirmed by the read above.
  const { error } = await adminClient().from("test_sessions").update(CHECK_REQUESTED()).eq("id", current.id).eq("owner_id", userId);
  if (error) throw new Error(error.message);
  return getTestSession(db, projectId);
}

export async function revokeTestSession({ db }: Session, projectId: string) {
  await db.from("test_sessions").delete().eq("project_id", projectId);
}

/**
 * Saves an uploaded Playwright storage-state file. Only cookies and local
 * storage for the project's allowed domains are kept, then encrypted.
 * The write goes through the service role because users cannot write the encrypted column.
 */
export async function uploadTestSession({ db, userId }: Session, projectId: string, json: unknown) {
  const project = await assertReady(db, projectId);
  const parsed = storageState.safeParse(json);
  if (!parsed.success) throw new InputError("This is not a Playwright storage-state file (expected { cookies: [...], origins: [...] }).");
  const filtered = filterToDomains(parsed.data, project.test_allowed_domains);
  if (!filtered.cookieCount && !filtered.state.origins.length) {
    throw new InputError(`The file has no cookies or storage for ${project.test_allowed_domains.join(", ")}. Sign in on that site before saving the file.`);
  }
  const row = {
    owner_id: userId,
    project_id: projectId,
    status: "active",
    source: "uploaded",
    encrypted_state: encryptSession(JSON.stringify(filtered.state)),
    cookie_count: filtered.cookieCount,
    domains: filtered.domains,
    expires_at: filtered.expiresAt?.toISOString() ?? null,
    recorded_at: new Date().toISOString(),
    error: null,
    // Every new login is checked right away.
    ...CHECK_REQUESTED(),
  };
  const { error } = await adminClient().from("test_sessions").upsert(row, { onConflict: "project_id" });
  if (error) throw new Error(error.message);
  return getTestSession(db, projectId);
}

/** The hidden login browser's latest screen, or null when it has not changed since `afterSeq`. */
export async function getLiveView(db: Db, projectId: string, afterSeq: number) {
  const row = maybe(
    await db.from("test_sessions").select("id, status, error, live_frame, live_url, frame_seq").eq("project_id", projectId).maybeSingle(),
    "test session",
  );
  if (!row) return null;
  const changed = row.frame_seq > afterSeq;
  return { status: row.status, error: row.error, seq: row.frame_seq, url: row.live_url, frame: changed ? row.live_frame : null };
}

/**
 * Queues a click, keystroke, scroll or "back" for the hidden login browser. Typed text is
 * encrypted before it is stored (it is usually a password) and the worker deletes it once applied.
 */
export async function sendLiveInput({ db }: Session, projectId: string, input: z.infer<typeof liveInput>) {
  const current = await getTestSession(db, projectId);
  if (!current || current.status !== "recording") throw new ConflictError("No login window is open for this project.");
  // Insert only: users can't read inputs back, so nothing is selected after the insert.
  const { error } = await db
      .from("test_session_inputs")
      .insert({
        session_id: current.id,
        kind: input.kind,
        x: input.kind === "click" ? input.x : null,
        y: input.kind === "click" ? input.y : null,
        dy: input.kind === "scroll" ? input.dy : null,
        key: input.kind === "key" ? input.key : null,
        payload: input.kind === "type" ? encryptSession(input.text) : null,
      });
  if (error) throw new Error(`Could not send the input: ${error.message}`);
}
