import { planNextAction, verifyTaskCompletion, type VerifierOutput } from "@/lib/ai/browser-agent";
import { AiUnavailableError } from "@/lib/ai/gemini-client";
import type { PersonaProfile, ResearchLanguage } from "@/lib/domain";
import { actionRecord, executeAction, isDestructive, validateAction, type PlannerOutput } from "./actions";
import { captureScreenshot, observe } from "./observe";
import type { GuardedSession } from "./session";

/*
 * The agent loop for one usability task: observe → plan → validate → (approve) →
 * execute, with success claims verified independently. Storage, approvals and
 * cancellation are supplied by the caller, so the worker (Postgres + Storage) and
 * the reliability evaluation (in memory) run exactly the same agent.
 */

/** "blocked": the site showed a bot check (Cloudflare, CAPTCHA…), which is not a usability failure. */
export type TaskOutcome = "completed" | "failed" | "gave_up" | "step_limit" | "cancelled" | "blocked";

export interface StepRecord {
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
}

export interface TaskAgentHooks {
  cancelled: () => Promise<boolean>;
  /** Stores the step's screenshot; returns its storage path (or null). */
  saveScreenshot: (step: number, shot: Buffer) => Promise<string | null>;
  saveStep: (row: StepRecord) => Promise<string>;
  updateStep: (id: string, patch: Partial<StepRecord>) => Promise<void>;
  /** Asks a human to approve a potentially destructive action. */
  requestApproval: (stepId: string, description: string) => Promise<"approved" | "denied" | "timeout" | "cancelled">;
}

export interface TaskAttempt {
  outcome: TaskOutcome;
  steps: number;
  finalThought: string;
  verifierNote: string | null;
  confusion: string[];
  visited: string[];
  model: string | null;
  promptVersion: string | null;
}

export async function attemptTask(
  input: {
    session: GuardedSession;
    persona: PersonaProfile;
    objective: string;
    language?: ResearchLanguage;
    task: { text: string; success_criteria: string };
    identity: { name: string; email: string; password: string };
    maxSteps: number;
    allowedDomains: string[];
  },
  hooks: TaskAgentHooks,
): Promise<TaskAttempt> {
  const { session, persona, task, identity, maxSteps } = input;
  const page = session.page;
  const history: string[] = [];
  const confusion: string[] = [];
  const visited: string[] = [];
  const recent: string[] = [];
  // The tester's own notes per page, given to the verifier to check claims against.
  const notes: string[] = [];
  let invalidStreak = 0;
  let rejectedClaims = 0;
  let model: string | null = null;
  let promptVersion: string | null = null;

  const finish = (outcome: TaskOutcome, steps: number, finalThought: string, verifierNote: string | null): TaskAttempt => ({
    outcome,
    steps,
    finalThought,
    verifierNote,
    confusion: [...new Set(confusion)],
    visited,
    model,
    promptVersion,
  });

  for (let step = 0; step < maxSteps; step++) {
    if (await hooks.cancelled()) return finish("cancelled", step, "", null);

    // 1. Observe and capture evidence. A bot check ends the attempt before any model call.
    const wall = await session.botWall();
    if (wall) {
      const shot = await captureScreenshot(page);
      const screenshot_path = await hooks.saveScreenshot(step, shot);
      await hooks.saveStep({ step_index: step, action_type: "wait", url_before: page.url(), url_after: page.url(), outcome: "blocked", error: `The site showed ${wall}`, screenshot_path, duration_ms: 0 });
      return finish("blocked", step, "", `the site showed ${wall}`);
    }
    const obs = await observe(page);
    visited.push(new URL(obs.url).pathname);
    const shot = await captureScreenshot(page);
    const screenshot_path = await hooks.saveScreenshot(step, shot);

    // 2. Plan.
    const started = Date.now();
    let plan: PlannerOutput;
    try {
      const result = await planNextAction(
        { persona, objective: input.objective, language: input.language, task, identity, step: step + 1, maxSteps, history: history.slice(-10), observation: obs },
        shot,
      );
      plan = result.data;
      model = result.model;
      promptVersion = result.promptVersion;
    } catch (err) {
      if (err instanceof AiUnavailableError) throw err;
      await hooks.saveStep({ step_index: step, action_type: "error", url_before: obs.url, url_after: obs.url, outcome: "error", error: "The AI planner failed to respond.", screenshot_path, duration_ms: Date.now() - started });
      history.push(`#${step + 1} (planner error)`);
      if (++invalidStreak >= 3) return finish("failed", step + 1, "", "the AI planner failed repeatedly");
      continue;
    }
    if (plan.confusion) confusion.push(plan.confusion);
    notes.push(`#${step + 1} on ${new URL(obs.url).pathname}: ${plan.observation_summary}`);

    // 3. Validate against the current page and the network policy.
    const validation = await validateAction(plan, obs, input.allowedDomains);
    if (!validation.ok) {
      await hooks.saveStep({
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
        await hooks.saveStep({ ...base, url_after: obs.url, outcome: "success", duration_ms: Date.now() - started });
        return finish("gave_up", step + 1, plan.thought, null);
      }
      const verdict = await verifyTaskCompletion({ task, claim: plan.thought, observation: obs, notes: notes.slice(-13, -1) }, shot).then(
        (r) => r.data,
        (): VerifierOutput => ({ completed: false, evidence: "The verifier failed to respond.", confidence: "low", unsupported_claims: [] }),
      );
      // A claim that something was checked or matched must be backed by what the tester actually saw.
      if (verdict.completed && verdict.unsupported_claims.length) {
        const unsupported = verdict.unsupported_claims.join("; ");
        await hooks.saveStep({ ...base, url_after: obs.url, outcome: "rejected", error: `Claim not supported by what was seen: ${unsupported}`, duration_ms: Date.now() - started });
        history.push(`#${step + 1} finish(completed) → REJECTED: your claim includes things you did not observe (${unsupported}). Go and check them, or finish without claiming them.`);
        if (++rejectedClaims >= 2) return finish("failed", step + 1, plan.thought, `claims could not be verified: ${unsupported}`);
        continue;
      }
      if (verdict.completed) {
        await hooks.saveStep({ ...base, url_after: obs.url, outcome: "success", duration_ms: Date.now() - started });
        return finish("completed", step + 1, plan.thought, `verified: ${verdict.evidence}`);
      }
      await hooks.saveStep({ ...base, url_after: obs.url, outcome: "rejected", error: `Completion not verified: ${verdict.evidence}`, duration_ms: Date.now() - started });
      history.push(`#${step + 1} finish(completed) → REJECTED by verifier: ${verdict.evidence}`);
      if (++rejectedClaims >= 2) return finish("failed", step + 1, plan.thought, `completion could not be verified: ${verdict.evidence}`);
      continue;
    }

    // 5. Human approval for potentially destructive actions.
    const risk = isDestructive(action);
    let pendingId: string | null = null;
    if (risk) {
      pendingId = await hooks.saveStep({ ...base, url_after: null, outcome: "awaiting_approval", duration_ms: 0 });
      const decision = await hooks.requestApproval(pendingId, risk);
      if (decision !== "approved") {
        await hooks.updateStep(pendingId, {
          outcome: "denied",
          error: decision === "timeout" ? "No reviewer decision in time; treated as denied" : "Denied by a human reviewer",
          url_after: obs.url,
        });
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
    if (pendingId) await hooks.updateStep(pendingId, final);
    else await hooks.saveStep({ ...base, ...final });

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
