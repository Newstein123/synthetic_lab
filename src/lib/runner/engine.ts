import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  planNextAction,
  verifyTaskCompletion,
  type PlannerInput,
  type VerifierInput,
  type VerifierOutput,
} from "@/lib/ai/browser-agent";
import { isAiConfigured } from "@/lib/ai/gemini";
import { analyzeRun } from "@/lib/analysis/analyze";
import { computeRunMetrics } from "@/lib/analysis/run-metrics";
import {
  actionRecord,
  executeAction,
  isDestructive,
  validateAction,
  type PlannerOutput,
} from "@/lib/browser/actions";
import { captureScreenshot, formatObservation, observe } from "@/lib/browser/observe";
import { GuardedSession } from "@/lib/browser/session";
import { config } from "@/lib/config";
import { db, newId, now } from "@/lib/db";
import type {
  ApplicationRow,
  BrowserActionRow,
  BrowserSessionRow,
  SyntheticUserRow,
  TaskResult,
  TestRunRow,
  TestScenarioRow,
  TestTaskRow,
} from "@/lib/db/types";
import { ConflictError, InputError } from "@/lib/errors";
import { getIntegrationStatus } from "@/lib/status";
import { registerRun, unregisterRun, waitForApproval } from "./registry";

/** Injection seam: production uses Gemini; the engine test uses a scripted planner. */
export interface AgentDeps {
  modelName: string;
  plan(input: PlannerInput): Promise<PlannerOutput>;
  verify(input: VerifierInput): Promise<VerifierOutput>;
  analyze(runId: string): Promise<unknown>;
}

const geminiDeps = (): AgentDeps => ({
  modelName: config.geminiModel,
  plan: planNextAction,
  verify: verifyTaskCompletion,
  analyze: (runId) => analyzeRun(runId),
});

interface RunContext {
  run: TestRunRow;
  scenario: TestScenarioRow;
  application: ApplicationRow;
  tasks: TestTaskRow[];
  signal: AbortSignal;
  deps: AgentDeps;
}

/** Validates preconditions, creates the run and its sessions, and executes it in the background. */
export async function startRun(scenarioId: string, deps?: AgentDeps): Promise<TestRunRow> {
  const store = await db();
  const scenario = await store.get("test_scenarios", scenarioId);
  if (!scenario) throw new InputError("Scenario not found");
  const application = scenario.application_id ? await store.get("applications", scenario.application_id) : null;
  if (!application) throw new InputError("The project has no website connected");
  if (!application.authorization_confirmed) throw new InputError("Website authorization has not been confirmed");
  const tasks = await store.list("test_tasks", { scenario_id: scenarioId }, { orderBy: "position" });
  if (!tasks.length) throw new InputError("Add at least one task");
  const assignments = await store.list("scenario_synthetic_users", { scenario_id: scenarioId });
  if (!assignments.length) throw new InputError("Assign at least one synthetic user");
  if (assignments.length > config.limits.maxSyntheticUsersPerRun) {
    throw new InputError(`At most ${config.limits.maxSyntheticUsersPerRun} synthetic users per run`);
  }
  if (!deps) {
    const status = await getIntegrationStatus();
    if (!isAiConfigured()) throw new InputError("Gemini is not configured — live runs are unavailable (demo mode)");
    if (!status.playwright.available) throw new InputError(status.playwright.detail);
  }
  const active = await store.list("test_runs", {
    scenario_id: scenarioId,
    status: ["queued", "running", "awaiting_approval"],
  });
  if (active.length) throw new ConflictError("This scenario already has a run in progress");

  const ts = now();
  const resolvedDeps = deps ?? geminiDeps();
  const run: TestRunRow = {
    id: newId(),
    project_id: scenario.project_id,
    scenario_id: scenarioId,
    status: "queued",
    mode: "live",
    is_demo: false,
    model: resolvedDeps.modelName,
    started_at: null,
    finished_at: null,
    error: null,
    metrics: null,
    report: null,
    analysis_status: "pending",
    created_at: ts,
  };
  await store.insert("test_runs", [run]);
  await store.insert(
    "browser_sessions",
    assignments.map((a) => ({
      id: newId(),
      run_id: run.id,
      synthetic_user_id: a.synthetic_user_id,
      status: "pending" as const,
      current_task_id: null,
      current_step: 0,
      task_results: tasks.map((t) => ({
        task_id: t.id,
        status: "not_started" as const,
        steps: 0,
        reason: "",
        verified_by: null,
        started_at: null,
        finished_at: null,
      })),
      pending_approval: null,
      last_screenshot_id: null,
      started_at: null,
      finished_at: null,
      error: null,
      created_at: ts,
    })),
  );

  const userSignal = registerRun(run.id);
  const signal = AbortSignal.any([userSignal, AbortSignal.timeout(config.limits.runTimeoutMs)]);
  void executeRun({ run, scenario, application, tasks, signal, deps: resolvedDeps });
  return run;
}

async function executeRun(ctx: RunContext) {
  const store = await db();
  const { run } = ctx;
  try {
    await store.update("test_runs", run.id, { status: "running", started_at: now() });
    const sessions = await store.list("browser_sessions", { run_id: run.id });
    const queue = [...sessions];
    const workers = Array.from({ length: Math.min(config.limits.sessionConcurrency, queue.length) }, async () => {
      while (queue.length) {
        const session = queue.shift()!;
        await runSession(ctx, session);
      }
    });
    await Promise.all(workers);

    const finishedAt = now();
    const [sessionsAfter, actions] = await Promise.all([
      store.list("browser_sessions", { run_id: run.id }),
      store.list("browser_actions", { run_id: run.id }),
    ]);
    const started = (await store.get("test_runs", run.id))!.started_at;
    const metrics = computeRunMetrics({ started_at: started, finished_at: finishedAt }, sessionsAfter, actions, ctx.tasks.length);
    await store.update("test_runs", run.id, { status: "analyzing", finished_at: finishedAt, metrics, analysis_status: "running" });

    try {
      await ctx.deps.analyze(run.id);
      await store.update("test_runs", run.id, { analysis_status: "done" });
    } catch (err) {
      console.error("[run] analysis failed", err);
      await store.update("test_runs", run.id, { analysis_status: "failed" });
    }
    const stoppedByUser = ctx.signal.aborted;
    const allCrashed = sessionsAfter.every((s) => s.status === "failed");
    await store.update("test_runs", run.id, {
      status: stoppedByUser ? "stopped" : allCrashed ? "failed" : "completed",
      error: stoppedByUser
        ? ctx.signal.reason instanceof Error
          ? ctx.signal.reason.message
          : "Stopped"
        : allCrashed
          ? sessionsAfter[0]?.error ?? "All sessions failed"
          : null,
    });
  } catch (err) {
    console.error("[run] failed", err);
    await store.update("test_runs", run.id, {
      status: "failed",
      finished_at: now(),
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    unregisterRun(run.id);
  }
}

function testIdentity(persona: SyntheticUserRow, runId: string) {
  const slug = persona.name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "") || "user";
  const suffix = runId.slice(0, 6);
  return {
    name: persona.name,
    email: `${slug}.${suffix}@example.test`,
    password: `Synth${suffix}9!`,
  };
}

async function runSession(ctx: RunContext, session: BrowserSessionRow) {
  const store = await db();
  const { run, tasks, signal, deps } = ctx;
  const persona = await store.get("synthetic_users", session.synthetic_user_id);
  const results: TaskResult[] = session.task_results.map((r) => ({ ...r }));
  const saveSession = (patch: Partial<BrowserSessionRow>) => store.update("browser_sessions", session.id, patch);

  if (!persona) {
    await saveSession({ status: "failed", error: "Synthetic user was deleted", finished_at: now() });
    return;
  }
  if (signal.aborted) {
    await saveSession({ status: "stopped", task_results: results.map((r) => ({ ...r, status: "stopped" })), finished_at: now() });
    return;
  }

  await saveSession({ status: "running", started_at: now() });
  const shotsDir = path.join(config.dataDir, "screenshots", run.id);
  await mkdir(shotsDir, { recursive: true });
  const identity = testIdentity(persona, run.id);
  let browser: GuardedSession | null = null;

  try {
    browser = await GuardedSession.create(ctx.application.allowed_domains);
    await browser.goto(ctx.application.base_url);
    await browser.settle();

    for (const [taskIndex, task] of tasks.entries()) {
      if (signal.aborted) break;
      results[taskIndex] = { ...results[taskIndex], started_at: now() };
      await saveSession({ current_task_id: task.id, current_step: 0, task_results: results });
      const outcome = await runTask(ctx, session, persona, task, browser, identity, shotsDir);
      results[taskIndex] = { ...results[taskIndex], ...outcome, finished_at: now() };
      await saveSession({ task_results: results });
    }

    const stopped = signal.aborted;
    await saveSession({
      status: stopped ? "stopped" : "completed",
      current_task_id: null,
      pending_approval: null,
      task_results: results.map((r) => (r.status === "not_started" && stopped ? { ...r, status: "stopped" } : r)),
      finished_at: now(),
    });
  } catch (err) {
    console.error("[session] crashed", err);
    await saveSession({
      status: signal.aborted ? "stopped" : "failed",
      error: err instanceof Error ? err.message.split("\n")[0] : String(err),
      current_task_id: null,
      pending_approval: null,
      task_results: results.map((r) => (r.status === "not_started" ? { ...r, status: signal.aborted ? "stopped" : "failed", reason: r.reason || "Session ended early" } : r)),
      finished_at: now(),
    });
  } finally {
    await browser?.close();
  }
}

async function runTask(
  ctx: RunContext,
  session: BrowserSessionRow,
  persona: SyntheticUserRow,
  task: TestTaskRow,
  browser: GuardedSession,
  identity: ReturnType<typeof testIdentity>,
  shotsDir: string,
): Promise<Pick<TaskResult, "status" | "steps" | "reason" | "verified_by">> {
  const store = await db();
  const { run, scenario, signal, deps } = ctx;
  const page = browser.page;
  const maxSteps = Math.min(scenario.max_steps_per_task, config.limits.maxStepsPerTask);
  const history: string[] = [];
  let invalidStreak = 0;
  let rejectedClaims = 0;
  const recent: string[] = [];

  const record = async (row: Omit<BrowserActionRow, "id" | "run_id" | "session_id" | "task_id" | "created_at">) => {
    const [saved] = await store.insert("browser_actions", [
      { id: newId(), run_id: run.id, session_id: session.id, task_id: task.id, created_at: now(), ...row },
    ]);
    return saved;
  };

  for (let step = 0; step < maxSteps; step++) {
    if (signal.aborted) return { status: "stopped", steps: step, reason: "Run stopped", verified_by: "stopped" };
    await store.update("browser_sessions", session.id, { current_step: step + 1 });

    // 1. Observe + capture evidence.
    const obs = await observe(page);
    const shotBuffer = await captureScreenshot(page);
    const shotId = newId();
    await writeFile(path.join(shotsDir, `${shotId}.jpg`), shotBuffer);
    await store.insert("screenshots", [
      {
        id: shotId,
        run_id: run.id,
        session_id: session.id,
        task_id: task.id,
        step_index: step,
        storage_path: `${run.id}/${shotId}.jpg`,
        page_url: obs.url,
        page_title: obs.title,
        width: 1280,
        height: 800,
        created_at: now(),
      },
    ]);
    await store.update("browser_sessions", session.id, { last_screenshot_id: shotId });
    const observationText = formatObservation(obs);

    // 2. Plan.
    const started = Date.now();
    let plan: PlannerOutput;
    try {
      plan = await deps.plan({
        persona,
        objective: scenario.objective,
        task,
        identity,
        step: step + 1,
        maxSteps,
        history: history.slice(-10),
        observationText,
        screenshot: shotBuffer,
        signal,
      });
    } catch (err) {
      if (signal.aborted) return { status: "stopped", steps: step, reason: "Run stopped", verified_by: "stopped" };
      const message = err instanceof Error ? err.message : String(err);
      await record(emptyAction(step, obs.url, shotId, "error", `Planner error: ${message}`, Date.now() - started));
      history.push(`#${step + 1} (planner error)`);
      if (++invalidStreak >= 3) return { status: "failed", steps: step + 1, reason: `AI planner failed repeatedly: ${message}`, verified_by: "error" };
      continue;
    }

    // 3. Validate.
    const validation = await validateAction(plan, obs, ctx.application.allowed_domains);
    if (!validation.ok) {
      await record({
        ...emptyAction(step, obs.url, shotId, validation.blocked ? "blocked" : "rejected", validation.error, Date.now() - started),
        action_type: plan.action,
        target_element_id: plan.element_id,
        value: plan.value,
        ai_reasoning: plan.thought,
        ai_confusion: plan.confusion,
      });
      history.push(`#${step + 1} ${plan.action} ${plan.element_id ?? plan.value ?? ""} → REJECTED: ${validation.error}`);
      if (++invalidStreak >= 3) return { status: "failed", steps: step + 1, reason: "Planner produced invalid actions repeatedly", verified_by: "error" };
      continue;
    }
    invalidStreak = 0;
    const action = validation.action;
    const base = {
      step_index: step,
      ...actionRecord(action),
      url_before: obs.url,
      ai_reasoning: plan.thought,
      ai_confusion: plan.confusion,
      screenshot_id: shotId,
    };

    // 4. Finish → independent verification of success claims.
    if (action.type === "finish") {
      if (action.status === "failed") {
        await record({ ...base, url_after: obs.url, outcome: "success", error: null, duration_ms: Date.now() - started });
        return { status: "failed", steps: step + 1, reason: `Gave up: ${plan.thought}`, verified_by: "ai_verifier" };
      }
      const verdict = await deps.verify({ task, claim: plan.thought, observationText, screenshot: shotBuffer, signal }).catch(
        (err): VerifierOutput => ({ completed: false, evidence: `Verifier error: ${(err as Error).message}`, confidence: "low" }),
      );
      if (verdict.completed) {
        await record({ ...base, url_after: obs.url, outcome: "success", error: null, duration_ms: Date.now() - started });
        return { status: "completed", steps: step + 1, reason: verdict.evidence, verified_by: "ai_verifier" };
      }
      await record({
        ...base,
        url_after: obs.url,
        outcome: "rejected",
        error: `Completion not verified: ${verdict.evidence}`,
        duration_ms: Date.now() - started,
      });
      history.push(`#${step + 1} finish(completed) → REJECTED by verifier: ${verdict.evidence}`);
      if (++rejectedClaims >= 2) {
        return { status: "failed", steps: step + 1, reason: `Completion could not be verified: ${verdict.evidence}`, verified_by: "ai_verifier" };
      }
      continue;
    }

    // 5. Human approval for potentially destructive actions.
    const risk = isDestructive(action);
    let pendingRow: BrowserActionRow | null = null;
    if (risk) {
      pendingRow = await record({ ...base, url_after: null, outcome: "awaiting_approval", error: null, duration_ms: 0 });
      await store.update("browser_sessions", session.id, {
        status: "awaiting_approval",
        pending_approval: { action_id: pendingRow.id, description: risk, requested_at: now() },
      });
      await store.update("test_runs", run.id, { status: "awaiting_approval" });
      const approved = await waitForApproval(run.id, session.id, config.limits.approvalTimeoutMs);
      await store.update("browser_sessions", session.id, { status: "running", pending_approval: null });
      const stillWaiting = (await store.list("browser_sessions", { run_id: run.id, status: "awaiting_approval" })).length;
      if (!stillWaiting && !signal.aborted) await store.update("test_runs", run.id, { status: "running" });
      if (!approved) {
        await store.update("browser_actions", pendingRow.id, { outcome: "denied", error: "Not approved by a human reviewer", url_after: obs.url });
        history.push(`#${step + 1} ${describe(base)} → DENIED by human reviewer; choose another way`);
        continue;
      }
    }

    // 6. Execute.
    let outcome: BrowserActionRow["outcome"] = "success";
    let error: string | null = null;
    try {
      await executeAction(page, action);
      const mayNavigate = action.type === "click" && ["link", "button"].includes(action.element.role);
      await browser.settle(mayNavigate ? { expectNavigationFrom: obs.url } : {});
    } catch (err) {
      outcome = "error";
      error = err instanceof Error ? err.message.split("\n")[0].slice(0, 300) : String(err);
    }
    const urlAfter = page.url();
    const blockedNav = browser.events.at(-1);
    if (blockedNav && (blockedNav.kind === "blocked_navigation" || blockedNav.kind === "blocked_redirect") && Date.parse(blockedNav.at) >= started) {
      outcome = "blocked";
      error = blockedNav.detail;
    }
    const final = { url_after: urlAfter, outcome, error, duration_ms: Date.now() - started };
    if (pendingRow) await store.update("browser_actions", pendingRow.id, final);
    else await record({ ...base, ...final });

    const signature = `${base.action_type}|${base.target_description}|${base.value}|${obs.url}`;
    recent.push(signature);
    let line = `#${step + 1} ${describe(base)} → ${outcome}${error ? `: ${error}` : ""}${urlAfter !== obs.url ? ` (now at ${urlAfter})` : ""}`;
    if (recent.length >= 3 && recent.slice(-3).every((s) => s === signature) && urlAfter === obs.url) {
      line += " — NOTE: this exact action was repeated 3 times without the page changing";
    }
    history.push(line);
  }
  return { status: "failed", steps: maxSteps, reason: `Step limit reached (${maxSteps}) without completing the task`, verified_by: "step_limit" };
}

function describe(a: { action_type: string; target_description: string | null; value: string | null }) {
  return [a.action_type, a.target_description, a.value ? `"${a.value}"` : null].filter(Boolean).join(" ");
}

function emptyAction(
  step: number,
  url: string,
  shotId: string,
  outcome: BrowserActionRow["outcome"],
  error: string,
  duration: number,
): Omit<BrowserActionRow, "id" | "run_id" | "session_id" | "task_id" | "created_at"> {
  return {
    step_index: step,
    action_type: "wait",
    target_element_id: null,
    target_description: null,
    value: null,
    url_before: url,
    url_after: url,
    ai_reasoning: null,
    ai_confusion: null,
    outcome,
    error,
    duration_ms: duration,
    screenshot_id: shotId,
  };
}
