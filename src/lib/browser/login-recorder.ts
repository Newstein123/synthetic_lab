import "server-only";
import type { Browser, BrowserContext } from "playwright";
import type { Tables } from "@/lib/db/database.types";
import { decryptSession, encryptSession } from "@/lib/security/session-crypto";
import { adminClient } from "@/lib/supabase/admin";
import { GuardedSession } from "./session";
import { filterToDomains, storageState, type StorageState } from "./storage-state";

/*
 * "Record test login": the worker opens a visible browser window at the
 * project's test website, a human signs in with a dedicated test account
 * (any method, including Google/GitHub), and on "Save session" only the
 * cookies and local storage for the project's allowed domains are captured
 * and encrypted. No password is ever seen or stored by SyntheticLab.
 */

const RECORDING_TIMEOUT_MS = 10 * 60_000;

/** Captures the context's state, keeping only the allowed domains. */
export async function captureState(context: BrowserContext, allowedDomains: string[]) {
  const raw = storageState.parse(await context.storageState());
  return filterToDomains(raw, allowedDomains);
}

export async function recordLogin(row: Tables<"test_sessions">, opts: { headless?: boolean } = {}) {
  const a = adminClient();
  const { data: project } = await a
    .from("projects")
    .select("test_url, test_allowed_domains, test_authorized_at")
    .eq("id", row.project_id)
    .eq("owner_id", row.owner_id)
    .single();
  const fail = (error: string) => a.from("test_sessions").update({ status: "failed", error }).eq("id", row.id);
  if (!project?.test_url || !project.test_authorized_at) {
    await fail("The project has no authorized test website.");
    return;
  }

  const { chromium } = await import("playwright");
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({
      headless: opts.headless ?? false,
      // A person signs in here; avoid the "controlled by automated software" bar.
      args: ["--disable-blink-features=AutomationControlled", "--no-first-run"],
      ignoreDefaultArgs: ["--enable-automation"],
    });
    // Any public domain is reachable so identity providers work; private networks stay blocked.
    const session = await GuardedSession.create(null, { browser });
    await session.goto(project.test_url);

    const deadline = Date.now() + RECORDING_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1000));
      const { data: current } = await a.from("test_sessions").select("status").eq("id", row.id).maybeSingle();
      // Revoked, cancelled, or replaced by an upload: stop and free the worker.
      if (!current || (current.status !== "recording" && current.status !== "save_requested")) return;
      await a.from("test_sessions").update({ heartbeat_at: new Date().toISOString() }).eq("id", row.id);
      if (current.status !== "save_requested") continue;

      const filtered = await captureState(session.context, project.test_allowed_domains);
      if (!filtered.cookieCount && !filtered.state.origins.length) {
        await a
          .from("test_sessions")
          .update({ status: "recording", error: `No login cookies for ${project.test_allowed_domains.join(", ")} yet. Finish signing in, then save again.` })
          .eq("id", row.id);
        continue;
      }
      await a
        .from("test_sessions")
        .update({
          status: "active",
          encrypted_state: encryptSession(JSON.stringify(filtered.state)),
          cookie_count: filtered.cookieCount,
          domains: filtered.domains,
          expires_at: filtered.expiresAt?.toISOString() ?? null,
          recorded_at: new Date().toISOString(),
          error: null,
        })
        .eq("id", row.id);
      return;
    }
    await fail("Recording timed out after 10 minutes.");
  } catch (err) {
    await fail(`The login window failed: ${err instanceof Error ? err.message.split("\n")[0].slice(0, 200) : "unknown error"}`);
  } finally {
    await browser?.close().catch(() => {});
  }
}

/** Loads and decrypts a project's saved test login for a run. Throws with a user-facing reason. */
export async function loadTestSession(projectId: string, ownerId: string): Promise<StorageState> {
  const { data } = await adminClient()
    .from("test_sessions")
    .select("status, encrypted_state, expires_at")
    .eq("project_id", projectId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (!data || data.status !== "active" || !data.encrypted_state) {
    throw new Error("This test starts logged in, but the project has no saved test login. Record one on the project page.");
  }
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) {
    throw new Error("The saved test login has expired. Record it again on the project page.");
  }
  return storageState.parse(JSON.parse(decryptSession(data.encrypted_state)));
}
