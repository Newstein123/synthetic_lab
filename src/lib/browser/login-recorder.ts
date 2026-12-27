import "server-only";
import { createHash } from "node:crypto";
import type { Browser, BrowserContext, Page } from "playwright";
import type { Tables } from "@/lib/db/database.types";
import { decryptSession, encryptSession } from "@/lib/security/session-crypto";
import { adminClient } from "@/lib/supabase/admin";
import { GuardedSession } from "./session";
import { filterToDomains, storageState, type StorageState } from "./storage-state";

/*
 * "Record test login": the worker opens a hidden browser at the project's test website and
 * shows it to the user inside SyntheticLab. Its latest screen is published on the session row;
 * the user's clicks and keystrokes come back through test_session_inputs (typed text encrypted,
 * deleted once applied). The user signs in with a dedicated test account, and on "Save session"
 * only the cookies and local storage for the project's allowed domains are captured and encrypted.
 * Passwords are never stored.
 */

const RECORDING_TIMEOUT_MS = 10 * 60_000;
const TICK_MS = 400;

/** Captures the context's state, keeping only the allowed domains. */
export async function captureState(context: BrowserContext, allowedDomains: string[]) {
  const raw = storageState.parse(await context.storageState());
  return filterToDomains(raw, allowedDomains);
}

export async function recordLogin(row: Tables<"test_sessions">, opts: { headless?: boolean } = {}) {
  try {
    await record(row, opts);
  } finally {
    // Screens of a login page are only needed while the user is signing in.
    await adminClient().from("test_sessions").update({ live_frame: null, live_url: null }).eq("id", row.id);
    await adminClient().from("test_session_inputs").delete().eq("session_id", row.id);
  }
}

/** Applies the user's queued inputs in order, then deletes them (typed text never stays stored). */
async function applyInputs(sessionId: string, page: Page) {
  const a = adminClient();
  const { data: inputs } = await a.from("test_session_inputs").select("*").eq("session_id", sessionId).order("id").limit(50);
  if (!inputs?.length) return false;
  for (const input of inputs) {
    try {
      if (input.kind === "click" && input.x !== null && input.y !== null) await page.mouse.click(input.x, input.y);
      else if (input.kind === "type" && input.payload) await page.keyboard.type(decryptSession(input.payload), { delay: 15 });
      else if (input.kind === "key" && input.key) await page.keyboard.press(input.key);
      else if (input.kind === "scroll" && input.dy !== null) await page.mouse.wheel(0, input.dy);
      else if (input.kind === "back") await page.goBack({ timeout: 10_000 }).catch(() => null);
    } catch {
      /* a click that misses, or a page that navigates mid-typing, is not fatal */
    }
  }
  await a.from("test_session_inputs").delete().eq("session_id", sessionId).lte("id", inputs.at(-1)!.id);
  await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => {});
  return true;
}

async function record(row: Tables<"test_sessions">, opts: { headless?: boolean }) {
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
      headless: opts.headless ?? true,
      // A person signs in here; avoid the "controlled by automated software" bar.
      args: ["--disable-blink-features=AutomationControlled", "--no-first-run"],
      ignoreDefaultArgs: ["--enable-automation"],
    });
    // Any public domain is reachable so identity providers work; private networks stay blocked.
    const session = await GuardedSession.create(null, { browser });
    await session.goto(project.test_url);

    const deadline = Date.now() + RECORDING_TIMEOUT_MS;
    let seq = 0;
    let lastFrame = "";
    let lastBeat = 0;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, TICK_MS));
      const { data: current } = await a.from("test_sessions").select("status").eq("id", row.id).maybeSingle();
      // Revoked, cancelled, or replaced by an upload: stop and free the worker.
      if (!current || (current.status !== "recording" && current.status !== "save_requested")) return;
      if (current.status === "recording") {
        // Once the user acts again, an earlier "not signed in yet" message no longer applies.
        if (await applyInputs(row.id, session.page)) await a.from("test_sessions").update({ error: null }).eq("id", row.id).not("error", "is", null);
        // Publish the screen only when it changed, so viewers fetch nothing new while it is still.
        const shot = (await session.page.screenshot({ type: "jpeg", quality: 55 }).catch(() => null))?.toString("base64");
        const hash = shot ? createHash("sha1").update(shot).digest("hex") : lastFrame;
        if (shot && hash !== lastFrame) {
          lastFrame = hash;
          await a.from("test_sessions").update({ live_frame: shot, live_url: session.page.url(), frame_seq: ++seq, heartbeat_at: new Date().toISOString() }).eq("id", row.id);
          lastBeat = Date.now();
        } else if (Date.now() - lastBeat > 2000) {
          await a.from("test_sessions").update({ heartbeat_at: new Date().toISOString() }).eq("id", row.id);
          lastBeat = Date.now();
        }
        continue;
      }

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
          // Checked right away, like an uploaded login (see login-check).
          check_status: "requested",
          check_requested_at: new Date().toISOString(),
          checked_at: null,
          check_url: null,
          check_note: null,
          check_frame: null,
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

/**
 * Loads and decrypts a saved test login for a run or a check. Runs frozen before named logins
 * carry no login id and use the project's oldest active login. Throws with a user-facing reason.
 */
export async function loadTestSession(target: { loginId: string } | { projectId: string }, ownerId: string): Promise<StorageState> {
  let q = adminClient().from("test_sessions").select("status, encrypted_state, expires_at, label").eq("owner_id", ownerId);
  q = "loginId" in target ? q.eq("id", target.loginId) : q.eq("project_id", target.projectId).eq("status", "active").order("created_at");
  const { data } = await q.limit(1).maybeSingle();
  if (!data || data.status !== "active" || !data.encrypted_state) {
    throw new Error("This test starts logged in, but its saved test login is missing or was deleted. Pick or record one on the project page.");
  }
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) {
    throw new Error(`The saved test login "${data.label}" has expired. Record it again on the project page.`);
  }
  return storageState.parse(JSON.parse(decryptSession(data.encrypted_state)));
}
