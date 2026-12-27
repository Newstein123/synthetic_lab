import "server-only";
import type { Tables } from "@/lib/db/database.types";
import { adminClient } from "@/lib/supabase/admin";
import { loadTestSession } from "./login-recorder";
import { judgeLogin, readSignals, type LoginVerdict, type PageSignals } from "./login-signals";
import { GuardedSession } from "./session";
import type { StorageState } from "./storage-state";

/*
 * "Check login": opens the project's test website with the saved login and once without it,
 * under the same guards as a test run, and stores a verdict, a note and a screenshot of the
 * page with the login. Costs no AI calls.
 */

interface Visit {
  signals: PageSignals;
  wall: string | null;
  shot: string | null;
}

async function visit(url: string, allowedDomains: string[], accessToken: string | null, state?: StorageState): Promise<Visit> {
  const session = await GuardedSession.create(allowedDomains, { storageState: state, accessToken });
  try {
    await session.goto(url);
    const wall = await session.botWall();
    const signals = { url: session.page.url(), ...(await session.page.evaluate(readSignals)) };
    const shot = state ? ((await session.page.screenshot({ type: "jpeg", quality: 60 }).catch(() => null))?.toString("base64") ?? null) : null;
    return { signals, wall, shot };
  } finally {
    await session.close();
  }
}

export async function checkLogin(row: Tables<"test_sessions">) {
  const a = adminClient();
  // check_note holds a LoginReason; for "error" it is followed by the error text ("error: …").
  const save = (fields: { check_status: string; check_note: string; check_url?: string | null; check_frame?: string | null }) =>
    a
      .from("test_sessions")
      .update({ check_url: null, check_frame: null, ...fields, checked_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("check_status", "running");
  try {
    const { data: project } = await a
      .from("projects")
      .select("test_url, test_allowed_domains, test_authorized_at, test_access_token")
      .eq("id", row.project_id)
      .eq("owner_id", row.owner_id)
      .single();
    if (!project?.test_url || !project.test_authorized_at) {
      await save({ check_status: "failed", check_note: "no_site" });
      return;
    }
    const state = await loadTestSession({ loginId: row.id }, row.owner_id);
    const token = project.test_access_token ?? null;
    const withLogin = await visit(project.test_url, project.test_allowed_domains, token, state);
    if (withLogin.wall) {
      await save({
        check_status: "unclear",
        check_note: "bot_wall",
        check_url: withLogin.signals.url,
        check_frame: withLogin.shot,
      });
      return;
    }
    const without = await visit(project.test_url, project.test_allowed_domains, token);
    const verdict: LoginVerdict = judgeLogin(withLogin.signals, without.signals);
    await save({ check_status: verdict.status, check_note: verdict.reason, check_url: withLogin.signals.url, check_frame: withLogin.shot });
  } catch (err) {
    const reason = err instanceof Error ? err.message.split("\n")[0].slice(0, 200) : "unknown error";
    await save({ check_status: "failed", check_note: `error: ${reason}` });
  }
}
