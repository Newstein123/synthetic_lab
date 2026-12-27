import "server-only";
import type { Session } from "@/lib/auth";
import { filterToDomains, storageState } from "@/lib/browser/storage-state";
import { config } from "@/lib/config";
import { maybe, must } from "@/lib/db/util";
import { ConflictError, InputError, LimitError, NotFoundError } from "@/lib/errors";
import { adminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";
import { encryptSession, sessionKeyConfigured } from "@/lib/security/session-crypto";
import type { z } from "zod";
import type { liveInput } from "@/lib/validation";
import { getProject } from "./projects";

// Columns users may read (the encrypted state is never selected through the user client).
const PUBLIC_COLUMNS =
  "id, project_id, label, status, source, cookie_count, domains, expires_at, recorded_at, error, updated_at, check_status, check_requested_at, checked_at, check_url, check_note, check_frame";

// The recorder heartbeats every second while its window is open (bumping updated_at).
const WINDOW_STALE_MS = 30_000;
// A login check takes two page loads; one still pending after this had no worker to run it.
const CHECK_STALE_MS = 3 * 60_000;

const NO_CHECK = { check_status: null, check_requested_at: null, checked_at: null, check_url: null, check_note: null, check_frame: null };
/** Fields that queue a fresh "Check login" and clear the previous result. */
const CHECK_REQUESTED = () => ({ ...NO_CHECK, check_status: "requested", check_requested_at: new Date().toISOString() });

/** Saved logins per project, one per role. */
export const MAX_TEST_LOGINS = 5;

type Row = { status: string; updated_at: string; expires_at: string | null; check_status: string | null; check_requested_at: string | null; error: string | null; check_note: string | null };

function view<T extends Row>(row: T) {
  // A window whose worker stopped (restart, crash) can never be saved; show it as closed instead of waiting forever.
  if ((row.status === "recording" || row.status === "save_requested") && Date.now() - new Date(row.updated_at).getTime() > WINDOW_STALE_MS) {
    return { ...row, status: "failed", error: "The login window was closed because the browser worker stopped. Record the login again.", expired: false };
  }
  if ((row.check_status === "requested" || row.check_status === "running") && Date.now() - new Date(row.check_requested_at ?? 0).getTime() > CHECK_STALE_MS) {
    return { ...row, check_status: "failed", check_note: "no_worker", expired: row.status === "active" && !isUsable(row) };
  }
  return { ...row, expired: row.status === "active" && !isUsable(row) };
}

/** A project's saved test logins, oldest first. */
export async function listTestLogins(db: Db, projectId: string) {
  const rows = must(await db.from("test_sessions").select(PUBLIC_COLUMNS).eq("project_id", projectId).order("created_at"), "test logins");
  return rows.map(view);
}

export async function getTestSession(db: Db, projectId: string, loginId: string) {
  const row = maybe(await db.from("test_sessions").select(PUBLIC_COLUMNS).eq("project_id", projectId).eq("id", loginId).maybeSingle(), "test login");
  return row ? view(row) : null;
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

function cleanLabel(label: string) {
  const trimmed = label.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > 40) throw new InputError("Give the login a name of up to 40 characters, e.g. Recruiter.");
  return trimmed;
}

async function assertRoomForLogin(db: Db, projectId: string, label: string) {
  const existing = await listTestLogins(db, projectId);
  if (existing.some((l) => l.label.toLowerCase() === label.toLowerCase())) throw new ConflictError(`There is already a login called "${label}".`);
  if (existing.length >= MAX_TEST_LOGINS) throw new LimitError(`A project can have at most ${MAX_TEST_LOGINS} saved test logins.`);
}

/**
 * Asks a browser worker to open a login browser that the user controls from the project page:
 * for a new named login, or to record an existing one again (which keeps its id, so tests using it stay linked).
 */
export async function requestRecording({ db, userId }: Session, projectId: string, target: { label: string } | { loginId: string }) {
  if (!config.loginRecording) {
    throw new InputError("Recording a login is turned off on this server. Upload a session file instead.");
  }
  await assertReady(db, projectId);
  if ("label" in target) {
    const label = cleanLabel(target.label);
    await assertRoomForLogin(db, projectId, label);
    return view(
      must(
        await db.from("test_sessions").insert({ project_id: projectId, label, status: "recording_requested", source: "recorded" }).select(PUBLIC_COLUMNS).single(),
        "test login",
      ),
    );
  }
  const current = await getTestSession(db, projectId, target.loginId);
  if (!current) throw new NotFoundError("Test login not found");
  // Users can't write the state columns; ownership was confirmed by the read above.
  const { error } = await adminClient()
    .from("test_sessions")
    .update({
      status: "recording_requested",
      source: "recorded",
      encrypted_state: null,
      cookie_count: 0,
      domains: [],
      expires_at: null,
      recorded_at: null,
      claimed_by: null,
      error: null,
      ...NO_CHECK,
    })
    .eq("id", current.id)
    .eq("owner_id", userId);
  if (error) throw new Error(error.message);
  return getTestSession(db, projectId, current.id);
}

/** The user finished signing in: the worker captures the session on its next poll. */
export async function requestSave({ db }: Session, projectId: string, loginId: string) {
  const current = await getTestSession(db, projectId, loginId);
  if (current?.status !== "recording") throw new ConflictError("No login window is open for this login.");
  return view(must(await db.from("test_sessions").update({ status: "save_requested" }).eq("id", loginId).select(PUBLIC_COLUMNS).single(), "test login"));
}

export async function cancelRecording({ db }: Session, projectId: string, loginId: string) {
  await db
    .from("test_sessions")
    .update({ status: "cancelled", error: "Cancelled by the user." })
    .eq("project_id", projectId)
    .eq("id", loginId)
    .in("status", ["recording_requested", "recording", "save_requested"]);
}

/** Asks a browser worker to open the test website with the saved login and report what it sees. */
export async function requestLoginCheck({ db, userId }: Session, projectId: string, loginId: string) {
  const current = await getTestSession(db, projectId, loginId);
  if (!current || current.status !== "active" || current.expired) throw new ConflictError("There is no active saved test login to check.");
  if (current.check_status === "requested" || current.check_status === "running") return current;
  // Users can't write the check columns; ownership was confirmed by the read above.
  const { error } = await adminClient().from("test_sessions").update(CHECK_REQUESTED()).eq("id", current.id).eq("owner_id", userId);
  if (error) throw new Error(error.message);
  return getTestSession(db, projectId, loginId);
}

export async function revokeTestSession({ db }: Session, projectId: string, loginId: string) {
  await db.from("test_sessions").delete().eq("project_id", projectId).eq("id", loginId);
}

/**
 * Saves an uploaded Playwright storage-state file. Only cookies and local
 * storage for the project's allowed domains are kept, then encrypted.
 * The write goes through the service role because users cannot write the encrypted column.
 */
export async function uploadTestSession({ db, userId }: Session, projectId: string, target: { label: string } | { loginId: string }, json: unknown) {
  const project = await assertReady(db, projectId);
  // Validate the target before reading the file, so a bad name is reported first.
  let loginId: string | null = null;
  let label: string | null = null;
  if ("label" in target) {
    label = cleanLabel(target.label);
    await assertRoomForLogin(db, projectId, label);
  } else {
    const current = await getTestSession(db, projectId, target.loginId);
    if (!current) throw new NotFoundError("Test login not found");
    loginId = current.id;
  }
  const parsed = storageState.safeParse(json);
  if (!parsed.success) throw new InputError("This is not a Playwright storage-state file (expected { cookies: [...], origins: [...] }).");
  const filtered = filterToDomains(parsed.data, project.test_allowed_domains);
  if (!filtered.cookieCount && !filtered.state.origins.length) {
    throw new InputError(`The file has no cookies or storage for ${project.test_allowed_domains.join(", ")}. Sign in on that site before saving the file.`);
  }
  const fields = {
    status: "active",
    source: "uploaded",
    encrypted_state: encryptSession(JSON.stringify(filtered.state)),
    cookie_count: filtered.cookieCount,
    domains: filtered.domains,
    expires_at: filtered.expiresAt?.toISOString() ?? null,
    recorded_at: new Date().toISOString(),
    error: null,
    claimed_by: null,
    // Every new login is checked right away.
    ...CHECK_REQUESTED(),
  };
  // The service role writes the encrypted column; ownership of an existing login was confirmed above.
  const result = loginId
    ? await adminClient().from("test_sessions").update(fields).eq("id", loginId).eq("owner_id", userId).select("id").single()
    : await adminClient().from("test_sessions").insert({ ...fields, owner_id: userId, project_id: projectId, label: label! }).select("id").single();
  const saved = must(result, "test login");
  return getTestSession(db, projectId, saved.id);
}

/** The hidden login browser's latest screen, or null when it has not changed since `afterSeq`. */
export async function getLiveView(db: Db, projectId: string, loginId: string, afterSeq: number) {
  const row = maybe(
    await db.from("test_sessions").select("id, status, error, live_frame, live_url, frame_seq").eq("project_id", projectId).eq("id", loginId).maybeSingle(),
    "test login",
  );
  if (!row) return null;
  const changed = row.frame_seq > afterSeq;
  return { status: row.status, error: row.error, seq: row.frame_seq, url: row.live_url, frame: changed ? row.live_frame : null };
}

/**
 * Queues a click, keystroke, scroll or "back" for the hidden login browser. Typed text is
 * encrypted before it is stored (it is usually a password) and the worker deletes it once applied.
 */
export async function sendLiveInput({ db }: Session, projectId: string, loginId: string, input: z.infer<typeof liveInput>) {
  const current = await getTestSession(db, projectId, loginId);
  if (!current || current.status !== "recording") throw new ConflictError("No login window is open for this login.");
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
