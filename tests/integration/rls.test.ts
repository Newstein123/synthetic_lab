import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { Database } from "@/lib/db/database.types";

/*
 * Row Level Security and ownership checks against the local Supabase stack
 * (`npm run db:start`). Two users sign up; user B must not be able to read,
 * change or attach data to anything user A owns.
 */

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

type Client = SupabaseClient<Database>;
// Node 20 has no global WebSocket; supabase-js needs one for its (unused) realtime client.
const OPTIONS = { auth: { persistSession: false }, realtime: { transport: WebSocket as never } };

/** Creates a confirmed user with the admin API (email confirmation is on), then signs in as them. */
async function signUp(label: string): Promise<{ client: Client; id: string }> {
  const admin = createClient<Database>(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, OPTIONS);
  const email = `rls-${label}-${Date.now()}@example.test`;
  const password = "rls-password-123";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = createClient<Database>(URL, ANON, OPTIONS);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error("sign in failed");
  return { client, id: data.user.id };
}

const ids: Record<string, string> = {};
let a: Client;
let b: Client;
let anon: Client;

beforeAll(async () => {
  ({ client: a } = await signUp("a"));
  ({ client: b } = await signUp("b"));
  anon = createClient<Database>(URL, ANON, OPTIONS);

  const project = await a.from("projects").insert({ name: "A's secret project" }).select().single();
  ids.project = project.data!.id;
  const persona = await a
    .from("synthetic_users")
    .insert({ project_id: ids.project, name: "Persona A", experience_level: "novice", technical_knowledge: "low", budget_sensitivity: "high", source: "manual" })
    .select()
    .single();
  ids.persona = persona.data!.id;
  const snapshot = await a.from("persona_snapshots").insert({ synthetic_user_id: ids.persona, version: 1, profile: { name: "Persona A" } }).select().single();
  ids.snapshot = snapshot.data!.id;
  const experiment = await a.from("research_experiments").insert({ project_id: ids.project, name: "Exp A", type: "problem_discovery" }).select().single();
  ids.experiment = experiment.data!.id;
  const run = await a
    .from("simulation_runs")
    .insert({ project_id: ids.project, experiment_id: ids.experiment, run_number: 1, provider: "mock", model: "m", experiment_config: {} })
    .select()
    .single();
  ids.run = run.data!.id;
  const response = await a
    .from("simulation_responses")
    .insert({ run_id: ids.run, persona_snapshot_id: ids.snapshot, question_position: 0, response: "secret answer" })
    .select()
    .single();
  ids.response = response.data!.id;
});

describe("row level security", () => {
  it("lets the owner read their own data", async () => {
    const { data } = await a.from("simulation_responses").select("response").eq("id", ids.response).single();
    expect(data?.response).toBe("secret answer");
  });

  it.each(["projects", "synthetic_users", "persona_snapshots", "research_experiments", "simulation_runs", "simulation_responses"] as const)(
    "hides %s from other users and anonymous visitors",
    async (table) => {
      for (const client of [b, anon]) {
        const { data, error } = await client.from(table).select("id");
        expect(error).toBeNull();
        expect(data).toEqual([]);
      }
    },
  );

  it("prevents other users from updating or deleting", async () => {
    const upd = await b.from("projects").update({ name: "hacked" }).eq("id", ids.project).select();
    expect(upd.data).toEqual([]);
    const del = await b.from("projects").delete().eq("id", ids.project).select();
    expect(del.data).toEqual([]);
    const { data } = await a.from("projects").select("name").eq("id", ids.project).single();
    expect(data?.name).toBe("A's secret project");
  });

  it("prevents attaching rows to another user's project", async () => {
    const { error } = await b
      .from("synthetic_users")
      .insert({ project_id: ids.project, name: "Intruder", experience_level: "novice", technical_knowledge: "low", budget_sensitivity: "low", source: "manual" });
    expect(error).not.toBeNull();
  });

  it("prevents spoofing owner_id", async () => {
    const { data: me } = await b.auth.getUser();
    const { data: other } = await a.auth.getUser();
    expect(me.user?.id).not.toBe(other.user?.id);
    const { error } = await b.from("projects").insert({ name: "spoof", owner_id: other.user!.id });
    expect(error).not.toBeNull();
  });

  it("keeps persona snapshots immutable, even for their owner", async () => {
    const { data } = await a.from("persona_snapshots").update({ profile: { name: "changed" } }).eq("id", ids.snapshot).select();
    expect(data).toEqual([]);
    const { data: snap } = await a.from("persona_snapshots").select("profile").eq("id", ids.snapshot).single();
    expect(snap?.profile).toEqual({ name: "Persona A" });
  });

  it("keeps stimulus images private to their owner", async () => {
    const { data: me } = await a.auth.getUser();
    const path = `${me.user!.id}/${ids.experiment}/screen.png`;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const up = await a.storage.from("stimuli").upload(path, png, { contentType: "image/png" });
    expect(up.error).toBeNull();
    const row = await a.from("experiment_stimuli").insert({ experiment_id: ids.experiment, caption: "Home", storage_path: path, mime_type: "image/png", size_bytes: png.length }).select().single();
    expect(row.error).toBeNull();

    // Another user can neither download the file nor see the row.
    expect((await b.storage.from("stimuli").download(path)).error).not.toBeNull();
    expect((await b.from("experiment_stimuli").select("id")).data).toEqual([]);
    // ...nor write into the owner's folder, or register a row pointing at it.
    const { data: other } = await b.auth.getUser();
    expect((await b.storage.from("stimuli").upload(`${me.user!.id}/${ids.experiment}/evil.png`, png, { contentType: "image/png" })).error).not.toBeNull();
    const spoof = await b.from("experiment_stimuli").insert({ experiment_id: ids.experiment, caption: "x", storage_path: `${other.user!.id}/${ids.experiment}/x.png`, mime_type: "image/png", size_bytes: 8 });
    expect(spoof.error).not.toBeNull();
    // The bucket is not public.
    expect((await anon.storage.from("stimuli").download(path)).error).not.toBeNull();
  });

  it("lets only the worker write browser steps, and only the owner read them", async () => {
    const { data: me } = await a.auth.getUser();
    const own = await a.from("browser_steps").insert({
      owner_id: me.user!.id, run_id: ids.run, response_id: ids.response, step_index: 0, action_type: "click", outcome: "success",
    });
    expect(own.error).not.toBeNull(); // users cannot forge recorded evidence
    const admin = createClient<Database>(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, OPTIONS);
    const worker = await admin.from("browser_steps").insert({
      owner_id: me.user!.id, run_id: ids.run, response_id: ids.response, step_index: 0, action_type: "click", outcome: "success",
    });
    expect(worker.error).toBeNull();
    expect((await a.from("browser_steps").select("id")).data).toHaveLength(1);
    expect((await b.from("browser_steps").select("id")).data).toEqual([]);
    // The job-claiming function is not callable by users.
    expect((await a.rpc("claim_browser_run", { worker_id: "x" })).error).not.toBeNull();
  });

  it("never exposes or accepts the encrypted test login through the user API", async () => {
    const { data: me } = await a.auth.getUser();
    const admin = createClient<Database>(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, OPTIONS);
    await admin.from("test_sessions").insert({ owner_id: me.user!.id, project_id: ids.project, status: "active", source: "uploaded", encrypted_state: "v1.secret" });
    // Metadata is visible to the owner…
    expect((await a.from("test_sessions").select("status").eq("project_id", ids.project).single()).data?.status).toBe("active");
    // …but the encrypted state is not, and users cannot write it.
    expect((await a.from("test_sessions").select("encrypted_state")).error).not.toBeNull();
    expect((await a.from("test_sessions").select("*")).error).not.toBeNull();
    expect((await a.from("test_sessions").update({ encrypted_state: "v1.forged" } as never).eq("project_id", ids.project)).error).not.toBeNull();
    expect((await b.from("test_sessions").select("status")).data).toEqual([]);
    expect((await a.rpc("claim_login_recording", { worker_id: "x" })).error).not.toBeNull();
    expect((await a.rpc("claim_login_check", { worker_id: "x" })).error).not.toBeNull();
  });

  it("keeps several named logins per project and links tests only to their own project's logins", async () => {
    const add = (c: Client, label: string) =>
      c.from("test_sessions").insert({ project_id: ids.project, label, status: "recording_requested", source: "recorded" }).select("id").single();
    const candidate = await add(a, "Candidate");
    expect(candidate.error).toBeNull();
    // Names are unique per project, ignoring case and surrounding spaces.
    expect((await add(a, " candidate ")).error?.code).toBe("23505");
    // B can't add a login to A's project or see A's logins.
    expect((await add(b, "Intruder")).error).not.toBeNull();
    expect((await b.from("test_sessions").select("id").eq("project_id", ids.project)).data).toEqual([]);
    // A test links to a login of its own project; a made-up id is refused.
    expect((await a.from("research_experiments").update({ test_session_id: candidate.data!.id }).eq("id", ids.experiment)).error).toBeNull();
    expect((await a.from("research_experiments").update({ test_session_id: crypto.randomUUID() }).eq("id", ids.experiment)).error).not.toBeNull();
    // Deleting the login unlinks the test instead of deleting it.
    expect((await a.from("test_sessions").delete().eq("id", candidate.data!.id)).error).toBeNull();
    const experiment = await a.from("research_experiments").select("id, test_session_id").eq("id", ids.experiment).single();
    expect(experiment.data).toEqual({ id: ids.experiment, test_session_id: null });
  });

  it("lets users start and cancel link checks but only the worker write their results", async () => {
    const start = (c: Client, n: number) =>
      c.from("link_checks").insert({ project_id: ids.project, check_number: n, start_url: "https://a.test/" }).select("id, status").single();
    const own = await start(a, 1);
    expect(own.error).toBeNull();
    expect(own.data!.status).toBe("queued");
    // B can't start one on A's project, or see A's.
    expect((await start(b, 2)).error).not.toBeNull();
    expect((await b.from("link_checks").select("id")).data).toEqual([]);
    // Users can't forge a status or results, on insert or update.
    const forged = await a
      .from("link_checks")
      .insert({ project_id: ids.project, check_number: 3, start_url: "https://a.test/", status: "completed", results: { broken: [] } } as never);
    expect(forged.error).not.toBeNull();
    expect((await a.from("link_checks").update({ status: "completed" } as never).eq("id", own.data!.id)).error).not.toBeNull();
    expect((await a.from("link_checks").update({ broken_count: 0 } as never).eq("id", own.data!.id)).error).not.toBeNull();
    // Asking to cancel is allowed; claiming the job is the worker's alone.
    expect((await a.from("link_checks").update({ cancel_requested: true }).eq("id", own.data!.id)).error).toBeNull();
    expect((await a.rpc("claim_link_check", { worker_id: "x" })).error).not.toBeNull();
    expect((await a.from("link_checks").delete().eq("id", own.data!.id)).error).toBeNull();
  });

  it("rate-limits each user separately and hides the counters", async () => {
    const hit = async (c: Client) => (await c.rpc("hit_rate_limit", { bucket: "test", max_hits: 2, window_seconds: 60 })).data?.[0]?.allowed;
    expect([await hit(a), await hit(a), await hit(a)]).toEqual([true, true, false]);
    // B has its own budget and cannot read or reset A's counters.
    expect(await hit(b)).toBe(true);
    expect((await b.from("rate_limits" as never).select("*")).error).not.toBeNull();
    expect((await anon.rpc("hit_rate_limit", { bucket: "test", max_hits: 2, window_seconds: 60 })).error).not.toBeNull();
  });

  it("cascades deletes from a project to its research data", async () => {
    await a.from("projects").delete().eq("id", ids.project);
    const { data } = await a.from("simulation_responses").select("id").eq("id", ids.response);
    expect(data).toEqual([]);
  });
});
