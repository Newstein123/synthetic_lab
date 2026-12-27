import "server-only";
import { AiUnavailableError } from "@/lib/ai/gemini-client";
import { config } from "@/lib/config";
import type { ExperimentConfig, ResponseRow, RunRow } from "@/lib/db/types";
import { personaProfile, type PersonaProfile } from "@/lib/domain";
import { withAiUsage } from "@/lib/ai/usage";
import { storedText } from "@/lib/research/stored-text";
import { analyzeRun } from "@/lib/research/run-worker";
import { adminClient } from "@/lib/supabase/admin";
import { loadTestSession } from "./login-recorder";
import { GuardedSession } from "./session";
import { attemptTask, type TaskOutcome } from "./task-agent";
import type { StorageState } from "./storage-state";

/*
 * Executes one usability-test run in the browser worker. Each persona gets an
 * isolated, network-guarded browser context and works through the tasks in
 * order. Every step is stored with a screenshot; risky clicks wait for a human
 * decision; cancellation is checked between steps. All state is in Postgres,
 * so a crashed worker's run is picked up again by another worker.
 */

const SHOTS = "browser-shots";

class StartPageBlockedError extends Error {}

export function executeBrowserRun(run: RunRow, workerId: string) {
  // Model calls made for this run count against its owner's usage.
  return withAiUsage({ ownerId: run.owner_id, projectId: run.project_id, runId: run.id }, () => browserRun(run, workerId));
}

async function browserRun(run: RunRow, workerId: string) {
  const a = adminClient();
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  if (!cfg.target) throw new Error("Run has no usability target");
  const owner = run.owner_id;
  const deadline = new Date(run.started_at ?? run.created_at).getTime() + config.limits.browserRunTimeoutMs;

  const heartbeat = setInterval(() => {
    void a.from("simulation_runs").update({ heartbeat_at: new Date().toISOString() }).eq("id", run.id).eq("claimed_by", workerId);
  }, 15_000);

  try {
    if (run.status === "analyzing") {
      await analyzeRun(run);
      return;
    }

    // Attempts interrupted by a crashed worker restart from scratch.
    const { data: interrupted } = await a.from("simulation_responses").select("id").eq("run_id", run.id).eq("owner_id", owner).eq("status", "running");
    if (interrupted?.length) {
      const ids = interrupted.map((r) => r.id);
      await a.from("browser_steps").delete().in("response_id", ids).eq("owner_id", owner);
      await a
        .from("simulation_responses")
        .update({ status: "pending", steps_taken: 0, pending_approval: null, approval_decision: null, claimed_at: null })
        .in("id", ids);
    }

    const { data: items, error } = await a.from("simulation_responses").select("*").eq("run_id", run.id).eq("owner_id", owner).order("question_position");
    if (error) throw new Error(error.message);
    const snapshotIds = [...new Set(items.map((i) => i.persona_snapshot_id))];
    const { data: snaps } = await a.from("persona_snapshots").select("id, profile").in("id", snapshotIds).eq("owner_id", owner);
    const profiles = new Map((snaps ?? []).map((s) => [s.id, personaProfile.parse(s.profile)]));

    const cancelled = async () => {
      const { data } = await a.from("simulation_runs").select("cancel_requested").eq("id", run.id).single();
      return Boolean(data?.cancel_requested) || Date.now() > deadline;
    };
    const progress = async () => {
      const count = async (status: string) =>
        (await a.from("simulation_responses").select("id", { count: "exact", head: true }).eq("run_id", run.id).eq("status", status)).count ?? 0;
      const [done, failed] = await Promise.all([count("completed"), count("failed")]);
      await a.from("simulation_runs").update({ progress_done: done, progress_failed: failed, heartbeat_at: new Date().toISOString() }).eq("id", run.id);
    };

    // Logged-in tests: every persona gets its own context seeded with the saved test login.
    let saved: StorageState | undefined;
    if (cfg.target.use_session) {
      try {
        saved = await loadTestSession(cfg.target.session_id ? { loginId: cfg.target.session_id } : { projectId: run.project_id }, owner);
      } catch (err) {
        const reason = err instanceof Error ? err.message : "The saved test login could not be loaded.";
        await a.from("simulation_responses").update({ status: "failed", task_outcome: "failed", error: reason }).eq("run_id", run.id).in("status", ["pending", "running"]);
        await a.from("simulation_runs").update({ status: "failed", error: reason, finished_at: new Date().toISOString() }).eq("id", run.id);
        return;
      }
    }

    // Read live, so a regenerated value applies to the next run without editing the experiment.
    const { data: access } = await a.from("projects").select("test_access_token").eq("id", run.project_id).eq("owner_id", owner).single();
    const accessToken = access?.test_access_token ?? null;

    let stop = false;
    const queue = snapshotIds.map((id) => items.filter((i) => i.persona_snapshot_id === id));
    await Promise.all(
      Array.from({ length: Math.min(config.limits.browserConcurrency, queue.length) }, async () => {
        while (queue.length && !stop) {
          const group = queue.shift()!;
          const persona = profiles.get(group[0].persona_snapshot_id)!;
          const result = await runPersona({ run, cfg, persona, group, cancelled, progress, saved, accessToken });
          if (result === "cancelled") stop = true;
        }
      }),
    );

    if (stop || (await cancelled())) {
      await a
        .from("simulation_responses")
        .update({ status: "failed", task_outcome: "cancelled", error: "The run was cancelled or reached its time limit." })
        .eq("run_id", run.id)
        .in("status", ["pending", "running"]);
      await a.from("simulation_runs").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", run.id);
      return;
    }
    await progress();
    // Nothing was actually attempted (e.g. every session hit a blocked start page): fail with the reason.
    const { data: completed } = await a.from("simulation_responses").select("id").eq("run_id", run.id).eq("status", "completed").limit(1);
    if (!completed?.length) {
      const { data: firstError } = await a.from("simulation_responses").select("error").eq("run_id", run.id).not("error", "is", null).limit(1).maybeSingle();
      await a
        .from("simulation_runs")
        .update({ status: "failed", error: firstError?.error ?? "No task attempt could be completed.", finished_at: new Date().toISOString() })
        .eq("id", run.id);
      return;
    }
    await analyzeRun(run);
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Synthetic identity for forms. example.com is reserved for documentation (RFC 2606), so mail to it is
 * never delivered, yet sites accept it, unlike the .test top-level domain many email checks reject.
 */
function testIdentity(persona: PersonaProfile, runId: string) {
  const slug = persona.name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "") || "user";
  const suffix = runId.slice(0, 6);
  return { name: persona.name, email: `${slug}.${suffix}@example.com`, password: `Synth${suffix}9!` };
}

async function runPersona(ctx: {
  run: RunRow;
  cfg: ExperimentConfig;
  persona: PersonaProfile;
  group: ResponseRow[];
  cancelled: () => Promise<boolean>;
  progress: () => Promise<void>;
  saved?: StorageState;
  accessToken: string | null;
}): Promise<"done" | "cancelled"> {
  const { run, cfg, persona, group } = ctx;
  const a = adminClient();
  const identity = testIdentity(persona, run.id);
  let session: GuardedSession | null = null;
  try {
    session = await GuardedSession.create(cfg.target!.allowed_domains, { storageState: ctx.saved, accessToken: ctx.accessToken });
    await session.goto(cfg.target!.url);
    await session.settle();
    // If the start page itself was blocked (e.g. a login wall on another domain), there is nothing to test.
    const blocked = session.events.find((e) => e.kind === "blocked_navigation" || e.kind === "blocked_redirect");
    if (blocked) throw new StartPageBlockedError(`The start page could not be opened: ${blocked.detail}`);
    // A bot check on the start page stops every task for this tester; no model calls are made.
    const wall = await session.botWall();
    if (wall) {
      const narrative = storedText(cfg.project.research_language).blockedAttempt(wall);
      await a
        .from("simulation_responses")
        .update({ status: "completed", task_outcome: "blocked", steps_taken: 0, response: narrative, completed_at: new Date().toISOString() })
        .in("id", group.filter((g) => g.status !== "completed" && g.status !== "failed").map((g) => g.id));
      await ctx.progress();
      return "done";
    }
    for (const item of group) {
      if (item.status === "completed" || item.status === "failed") continue;
      if (await ctx.cancelled()) return "cancelled";
      const task = cfg.questions.find((q) => q.position === item.question_position)!;
      await a.from("simulation_responses").update({ status: "running", claimed_at: new Date().toISOString() }).eq("id", item.id);
      const outcome = await runTask({ ...ctx, session, item, identity, task: { text: task.text, success_criteria: task.success_criteria ?? "" } });
      await ctx.progress();
      if (outcome === "cancelled") return "cancelled";
    }
    return "done";
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    const message = err instanceof Error ? err.message.split("\n")[0].slice(0, 400) : "Browser session failed";
    console.error("[browser] session failed", message);
    await a
      .from("simulation_responses")
      .update({ status: "failed", task_outcome: "failed", error: err instanceof StartPageBlockedError ? message : `Browser session failed: ${message}` })
      .in("id", group.filter((g) => g.status !== "completed").map((g) => g.id))
      .in("status", ["pending", "running"]);
    await ctx.progress();
    return "done";
  } finally {
    await session?.close();
  }
}

async function runTask(ctx: {
  run: RunRow;
  cfg: ExperimentConfig;
  persona: PersonaProfile;
  session: GuardedSession;
  item: ResponseRow;
  identity: ReturnType<typeof testIdentity>;
  task: { text: string; success_criteria: string };
  cancelled: () => Promise<boolean>;
}): Promise<TaskOutcome> {
  const { run, cfg, item } = ctx;
  const a = adminClient();
  const owner = run.owner_id;

  const attempt = await attemptTask(
    {
      session: ctx.session,
      persona: ctx.persona,
      objective: cfg.experiment.objective,
      language: cfg.project.research_language,
      task: ctx.task,
      identity: ctx.identity,
      maxSteps: Math.min(cfg.target!.max_steps_per_task, config.limits.maxStepsPerTask),
      allowedDomains: cfg.target!.allowed_domains,
    },
    {
      cancelled: ctx.cancelled,
      saveScreenshot: async (step, shot) => {
        const shotPath = `${owner}/${run.id}/${crypto.randomUUID()}.jpg`;
        const upload = await a.storage.from(SHOTS).upload(shotPath, shot, { contentType: "image/jpeg" });
        const screenshot_path = upload.error ? null : shotPath;
        await a.from("simulation_responses").update({ steps_taken: step + 1, live_screenshot_path: screenshot_path }).eq("id", item.id);
        return screenshot_path;
      },
      saveStep: async (row) => {
        const { data, error } = await a
          .from("browser_steps")
          .insert({ ...row, run_id: run.id, response_id: item.id, owner_id: owner })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        return data.id;
      },
      updateStep: async (id, patch) => {
        await a.from("browser_steps").update(patch).eq("id", id);
      },
      requestApproval: async (stepId, description) => {
        // The owner pre-approved risky clicks on their own test site for this run.
        if (cfg.target?.auto_approve) return "approved";
        await a
          .from("simulation_responses")
          .update({ pending_approval: { step_id: stepId, description, requested_at: new Date().toISOString() }, approval_decision: null })
          .eq("id", item.id);
        const decision = await waitForDecision(item.id, ctx.cancelled);
        await a.from("simulation_responses").update({ pending_approval: null, approval_decision: null }).eq("id", item.id);
        return decision;
      },
    },
  );

  const { outcome, steps, finalThought, verifierNote, confusion } = attempt;
  const status = outcome === "cancelled" ? "failed" : "completed";
  const path = [...new Set(attempt.visited)].slice(0, 8).join(" → ");
  const t = storedText(cfg.project.research_language);
  const narrative = [
    t.attemptOutcome(outcome, steps, verifierNote),
    finalThought ? t.finalNote(finalThought) : null,
    confusion.length ? t.confusionNoted(confusion) : null,
    path ? t.pagesVisited(path) : null,
  ]
    .filter(Boolean)
    .join("\n");
  await a
    .from("simulation_responses")
    .update({
      status,
      task_outcome: outcome,
      steps_taken: steps,
      response: narrative,
      reasoning: verifierNote ?? finalThought,
      concerns: confusion.slice(0, 5),
      sentiment: outcome === "completed" ? (confusion.length ? "mixed" : "positive") : "negative",
      self_reported_confidence: "medium",
      missing_information: null,
      model: attempt.model,
      prompt_version: attempt.promptVersion,
      pending_approval: null,
      completed_at: new Date().toISOString(),
      error: outcome === "cancelled" ? "The run was cancelled." : null,
    })
    .eq("id", item.id);
  return outcome;
}

/** Polls for a reviewer's decision on a pending approval. */
async function waitForDecision(responseId: string, cancelled: () => Promise<boolean>): Promise<"approved" | "denied" | "timeout" | "cancelled"> {
  const until = Date.now() + config.limits.approvalTimeoutMs;
  while (Date.now() < until) {
    const { data } = await adminClient().from("simulation_responses").select("approval_decision").eq("id", responseId).single();
    if (data?.approval_decision === "approved" || data?.approval_decision === "denied") return data.approval_decision;
    if (await cancelled()) return "cancelled";
    await new Promise((r) => setTimeout(r, 1000));
  }
  return "timeout";
}
