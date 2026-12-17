import "server-only";
import { planNextAction, verifyTaskCompletion, type VerifierOutput } from "@/lib/ai/browser-agent";
import { AiUnavailableError } from "@/lib/ai/gemini-client";
import { config } from "@/lib/config";
import type { ExperimentConfig, ResponseRow, RunRow } from "@/lib/db/types";
import { personaProfile, type PersonaProfile } from "@/lib/domain";
import { analyzeRun } from "@/lib/research/run-worker";
import { adminClient } from "@/lib/supabase/admin";
import { actionRecord, executeAction, isDestructive, validateAction, type PlannerOutput } from "./actions";
import { captureScreenshot, observe } from "./observe";
import { loadTestSession } from "./login-recorder";
import { GuardedSession } from "./session";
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
type TaskOutcome = "completed" | "failed" | "gave_up" | "step_limit" | "cancelled";

export async function executeBrowserRun(run: RunRow, workerId: string) {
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
        saved = await loadTestSession(run.project_id, owner);
      } catch (err) {
        const reason = err instanceof Error ? err.message : "The saved test login could not be loaded.";
        await a.from("simulation_responses").update({ status: "failed", task_outcome: "failed", error: reason }).eq("run_id", run.id).in("status", ["pending", "running"]);
        await a.from("simulation_runs").update({ status: "failed", error: reason, finished_at: new Date().toISOString() }).eq("id", run.id);
        return;
      }
    }

    let stop = false;
    const queue = snapshotIds.map((id) => items.filter((i) => i.persona_snapshot_id === id));
    await Promise.all(
      Array.from({ length: Math.min(config.limits.browserConcurrency, queue.length) }, async () => {
        while (queue.length && !stop) {
          const group = queue.shift()!;
          const persona = profiles.get(group[0].persona_snapshot_id)!;
          const result = await runPersona({ run, cfg, persona, group, cancelled, progress, saved });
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

function testIdentity(persona: PersonaProfile, runId: string) {
  const slug = persona.name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "") || "user";
  const suffix = runId.slice(0, 6);
  return { name: persona.name, email: `${slug}.${suffix}@example.test`, password: `Synth${suffix}9!` };
}

async function runPersona(ctx: {
  run: RunRow;
  cfg: ExperimentConfig;
  persona: PersonaProfile;
  group: ResponseRow[];
  cancelled: () => Promise<boolean>;
  progress: () => Promise<void>;
  saved?: StorageState;
}): Promise<"done" | "cancelled"> {
  const { run, cfg, persona, group } = ctx;
  const a = adminClient();
  const identity = testIdentity(persona, run.id);
  let session: GuardedSession | null = null;
  try {
    session = await GuardedSession.create(cfg.target!.allowed_domains, { storageState: ctx.saved });
    await session.goto(cfg.target!.url);
    await session.settle();
    // If the start page itself was blocked (e.g. a login wall on another domain), there is nothing to test.
    const blocked = session.events.find((e) => e.kind === "blocked_navigation" || e.kind === "blocked_redirect");
    if (blocked) throw new StartPageBlockedError(`The start page could not be opened: ${blocked.detail}`);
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
  const { run, cfg, persona, session, item, identity, task } = ctx;
  const a = adminClient();
  const owner = run.owner_id;
  const page = session.page;
  const maxSteps = Math.min(cfg.target!.max_steps_per_task, config.limits.maxStepsPerTask);
  const history: string[] = [];
  const confusion: string[] = [];
  const visited: string[] = [];
  const recent: string[] = [];
  let invalidStreak = 0;
  let rejectedClaims = 0;
  let model: string | null = null;
  let promptVersion: string | null = null;

  const saveStep = async (row: {
    step_index: number;
    action_type: string;
    target_description?: string | null;
    value?: string | null;
    url_before: string;
    url_after?: string | null;
    outcome: string;
    error?: string | null;
    ai_thought?: string | null;
    ai_confusion?: string | null;
    screenshot_path: string | null;
    duration_ms: number;
  }) => {
    const { data, error } = await a
      .from("browser_steps")
      .insert({ ...row, run_id: run.id, response_id: item.id, owner_id: owner })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return data.id;
  };

  const finish = async (outcome: TaskOutcome, steps: number, finalThought: string, verifierNote: string | null) => {
    const status = outcome === "cancelled" ? "failed" : "completed";
    const path = [...new Set(visited)].slice(0, 8).join(" → ");
    const narrative = [
      `Outcome: ${outcome.replace("_", " ")} after ${steps} step${steps === 1 ? "" : "s"}${verifierNote ? ` (${verifierNote})` : ""}.`,
      finalThought ? `Participant's final note: "${finalThought}"` : null,
      confusion.length ? `Confusion noted: ${[...new Set(confusion)].join(" | ")}` : null,
      path ? `Pages visited: ${path}` : null,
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
        concerns: [...new Set(confusion)].slice(0, 5),
        sentiment: outcome === "completed" ? (confusion.length ? "mixed" : "positive") : "negative",
        self_reported_confidence: "medium",
        missing_information: null,
        model,
        prompt_version: promptVersion,
        pending_approval: null,
        completed_at: new Date().toISOString(),
        error: outcome === "cancelled" ? "The run was cancelled." : null,
      })
      .eq("id", item.id);
    return outcome;
  };

  for (let step = 0; step < maxSteps; step++) {
    if (await ctx.cancelled()) return finish("cancelled", step, "", null);

    // 1. Observe and capture evidence.
    const obs = await observe(page);
    visited.push(new URL(obs.url).pathname);
    const shot = await captureScreenshot(page);
    const shotPath = `${owner}/${run.id}/${crypto.randomUUID()}.jpg`;
    const upload = await a.storage.from(SHOTS).upload(shotPath, shot, { contentType: "image/jpeg" });
    const screenshot_path = upload.error ? null : shotPath;
    await a.from("simulation_responses").update({ steps_taken: step + 1, live_screenshot_path: screenshot_path }).eq("id", item.id);

    // 2. Plan.
    const started = Date.now();
    let plan: PlannerOutput;
    try {
      const result = await planNextAction(
        { persona, objective: cfg.experiment.objective, task, identity, step: step + 1, maxSteps, history: history.slice(-10), observation: obs },
        shot,
      );
      plan = result.data;
      model = result.model;
      promptVersion = result.promptVersion;
    } catch (err) {
      if (err instanceof AiUnavailableError) throw err;
      await saveStep({ step_index: step, action_type: "error", url_before: obs.url, url_after: obs.url, outcome: "error", error: "The AI planner failed to respond.", screenshot_path, duration_ms: Date.now() - started });
      history.push(`#${step + 1} (planner error)`);
      if (++invalidStreak >= 3) return finish("failed", step + 1, "", "the AI planner failed repeatedly");
      continue;
    }
    if (plan.confusion) confusion.push(plan.confusion);

    // 3. Validate against the current page and the network policy.
    const validation = await validateAction(plan, obs, cfg.target!.allowed_domains);
    if (!validation.ok) {
      await saveStep({
        step_index: step,
        action_type: plan.action === "screenshot" ? "wait" : plan.action,
        target_description: plan.element_id,
        value: plan.action === "fill" ? null : plan.value,
        url_before: obs.url,
        url_after: obs.url,
        outcome: validation.blocked ? "blocked" : "rejected",
        error: validation.error,
        ai_thought: plan.thought,
        ai_confusion: plan.confusion,
        screenshot_path,
        duration_ms: Date.now() - started,
      });
      history.push(`#${step + 1} ${plan.action} ${plan.element_id ?? plan.value ?? ""} → REJECTED: ${validation.error}`);
      if (++invalidStreak >= 3) return finish("failed", step + 1, plan.thought, "the planner produced invalid actions repeatedly");
      continue;
    }
    invalidStreak = 0;
    const action = validation.action;
    const rec = actionRecord(action);
    const base = {
      step_index: step,
      action_type: rec.action_type === "screenshot" ? "wait" : rec.action_type,
      target_description: rec.target_description,
      value: rec.value,
      url_before: obs.url,
      ai_thought: plan.thought,
      ai_confusion: plan.confusion,
      screenshot_path,
    };

    // 4. Finish: success claims are verified independently.
    if (action.type === "finish") {
      if (action.status === "failed") {
        await saveStep({ ...base, url_after: obs.url, outcome: "success", duration_ms: Date.now() - started });
        return finish("gave_up", step + 1, plan.thought, null);
      }
      const verdict = await verifyTaskCompletion({ task, claim: plan.thought, observation: obs }, shot).then(
        (r) => r.data,
        (): VerifierOutput => ({ completed: false, evidence: "The verifier failed to respond.", confidence: "low" }),
      );
      if (verdict.completed) {
        await saveStep({ ...base, url_after: obs.url, outcome: "success", duration_ms: Date.now() - started });
        return finish("completed", step + 1, plan.thought, `verified: ${verdict.evidence}`);
      }
      await saveStep({ ...base, url_after: obs.url, outcome: "rejected", error: `Completion not verified: ${verdict.evidence}`, duration_ms: Date.now() - started });
      history.push(`#${step + 1} finish(completed) → REJECTED by verifier: ${verdict.evidence}`);
      if (++rejectedClaims >= 2) return finish("failed", step + 1, plan.thought, `completion could not be verified: ${verdict.evidence}`);
      continue;
    }

    // 5. Human approval for potentially destructive actions.
    const risk = isDestructive(action);
    let pendingId: string | null = null;
    if (risk) {
      pendingId = await saveStep({ ...base, url_after: null, outcome: "awaiting_approval", duration_ms: 0 });
      await a
        .from("simulation_responses")
        .update({ pending_approval: { step_id: pendingId, description: risk, requested_at: new Date().toISOString() }, approval_decision: null })
        .eq("id", item.id);
      const decision = await waitForDecision(item.id, ctx.cancelled);
      await a.from("simulation_responses").update({ pending_approval: null, approval_decision: null }).eq("id", item.id);
      if (decision !== "approved") {
        await a
          .from("browser_steps")
          .update({ outcome: "denied", error: decision === "timeout" ? "No reviewer decision in time; treated as denied" : "Denied by a human reviewer", url_after: obs.url })
          .eq("id", pendingId);
        history.push(`#${step + 1} ${rec.action_type} ${rec.target_description ?? ""} → DENIED by a human reviewer; choose another way`);
        if (decision === "cancelled") return finish("cancelled", step + 1, "", null);
        continue;
      }
    }

    // 6. Execute and let the page settle.
    let outcome = "success";
    let error: string | null = null;
    try {
      await executeAction(page, action);
      const mayNavigate = action.type === "click" && ["link", "button"].includes(action.element.role);
      await session.settle(mayNavigate ? { expectNavigationFrom: obs.url } : {});
    } catch (err) {
      outcome = "error";
      error = err instanceof Error ? err.message.split("\n")[0].slice(0, 300) : "Action failed";
    }
    const urlAfter = page.url();
    const lastEvent = session.events.at(-1);
    if (lastEvent && (lastEvent.kind === "blocked_navigation" || lastEvent.kind === "blocked_redirect") && Date.parse(lastEvent.at) >= started) {
      outcome = "blocked";
      error = lastEvent.detail;
    }
    const final = { url_after: urlAfter, outcome, error, duration_ms: Date.now() - started };
    if (pendingId) await a.from("browser_steps").update(final).eq("id", pendingId);
    else await saveStep({ ...base, ...final });

    const signature = `${rec.action_type}|${rec.target_description}|${rec.value}|${obs.url}`;
    recent.push(signature);
    let line = `#${step + 1} ${[rec.action_type, rec.target_description, rec.value ? `"${rec.value}"` : null].filter(Boolean).join(" ")} → ${outcome}${error ? `: ${error}` : ""}${urlAfter !== obs.url ? ` (now at ${urlAfter})` : ""}`;
    if (recent.length >= 3 && recent.slice(-3).every((s) => s === signature) && urlAfter === obs.url) {
      line += " — NOTE: this exact action was repeated 3 times without the page changing";
    }
    history.push(line);
  }
  return finish("step_limit", maxSteps, "", `step limit of ${maxSteps} reached`);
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
