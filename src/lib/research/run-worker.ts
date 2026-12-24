import "server-only";
import { AiResponseError, AiUnavailableError, type InlineImage } from "@/lib/ai/gemini-client";
import { analyzeResponses, auditFindings } from "@/lib/ai/research-analyzer";
import { generateReport } from "@/lib/ai/report-generator";
import { checkResponse, evaluatePersonaAnswers } from "@/lib/ai/response-validator";
import { simulateResponse } from "@/lib/ai/simulation-engine";
import { withAiUsage } from "@/lib/ai/usage";
import { analyzeUxIssues, parseStepRef } from "@/lib/ai/ux-issue-analyzer";
import { config } from "@/lib/config";
import type { ExperimentConfig, ResponseFlag, ResponseRow, RunRow } from "@/lib/db/types";
import { personaProfile, type PersonaProfile } from "@/lib/domain";
import { storedText } from "@/lib/research/stored-text";
import { adminClient } from "@/lib/supabase/admin";
import { SYNTHETIC_DISCLAIMER, type ReportLimitations, type ReportSections } from "./report-types";
import { repetitionFlags, ruleFindings, usabilityFindings, type RuleResponse } from "./rules";
import { pagePath, settleSeverity, sortIssues, UNFINISHED_OUTCOMES, type UxIssue, type UxUnfinishedAttempt } from "./ux-issues";

/*
 * Background execution of simulation runs.
 *
 * All state lives in the database (run status, per-item status, attempts,
 * heartbeat), so a run survives the browser closing and can be resumed after a
 * server restart: GET /api/runs/[id] restarts the worker when the heartbeat is
 * stale. Moving to a queue (BullMQ, Workflow SDK, ...) only changes how
 * processRun() is invoked.
 *
 * Uses the service-role client; every query is filtered by the run's owner_id.
 */

const g = globalThis as { __syntheticLabWorkers?: Set<string> };
const inFlight = (g.__syntheticLabWorkers ??= new Set());

export function isWorkerActive(runId: string) {
  return inFlight.has(runId);
}

const TERMINAL = new Set(["completed", "failed", "cancelled"]);
const RUN_DEADLINE_MS = 30 * 60_000;

export async function processRun(runId: string, opts: { reanalyze?: boolean } = {}) {
  if (inFlight.has(runId)) return;
  inFlight.add(runId);
  try {
    await execute(runId, opts);
  } catch (err) {
    console.error("[run-worker]", runId, err instanceof Error ? `${err.name}: ${err.message}` : "unknown error");
    await adminClient()
      .from("simulation_runs")
      .update({
        status: "failed",
        error: err instanceof AiUnavailableError ? err.message : "The run stopped because of an unexpected server error.",
        finished_at: new Date().toISOString(),
      })
      .eq("id", runId)
      .not("status", "in", "(completed,cancelled)");
  } finally {
    inFlight.delete(runId);
  }
}

async function loadRun(runId: string) {
  const { data, error } = await adminClient().from("simulation_runs").select("*").eq("id", runId).single();
  if (error) throw new Error(error.message);
  return data;
}

async function patchRun(run: RunRow, patch: Partial<RunRow>) {
  const { error } = await adminClient()
    .from("simulation_runs")
    .update({ ...patch, heartbeat_at: new Date().toISOString() })
    .eq("id", run.id)
    .eq("owner_id", run.owner_id);
  if (error) throw new Error(error.message);
}

async function execute(runId: string, opts: { reanalyze?: boolean }) {
  const run = await loadRun(runId);
  // Model calls made for this run count against its owner's usage.
  await withAiUsage({ ownerId: run.owner_id, projectId: run.project_id, runId: run.id }, () => executeRun(run, opts));
}

async function executeRun(run: RunRow, opts: { reanalyze?: boolean }) {
  if (opts.reanalyze) {
    if (run.status !== "completed") return;
    await analyzeRun(run);
    return;
  }
  if (TERMINAL.has(run.status)) return;

  if (run.status === "queued" || run.status === "running") {
    await patchRun(run, { status: "running", started_at: run.started_at ?? new Date().toISOString() });
    // Items claimed by a worker that died are released (only one worker runs per run).
    await adminClient()
      .from("simulation_responses")
      .update({ status: "pending", claimed_at: null })
      .eq("run_id", run.id)
      .eq("owner_id", run.owner_id)
      .eq("status", "running");
    const outcome = await simulate(run);
    if (outcome === "cancelled") {
      await patchRun(run, { status: "cancelled", finished_at: new Date().toISOString() });
      return;
    }
  }
  await analyzeRun(run);
}

// ── Stimuli ────────────────────────────────────────────────────────────

/** Downloads the run's frozen screens once. Missing files are skipped (and their ref dropped). */
async function loadStimuli(run: RunRow, cfg: ExperimentConfig) {
  const refs: { ref: string; caption: string }[] = [];
  const images: InlineImage[] = [];
  for (const s of cfg.stimuli ?? []) {
    if (!s.storage_path.startsWith(`${run.owner_id}/`)) continue;
    const { data, error } = await adminClient().storage.from("stimuli").download(s.storage_path);
    if (error || !data) {
      console.warn("[run-worker] stimulus missing", s.id);
      continue;
    }
    refs.push({ ref: s.ref, caption: s.caption });
    images.push({ mimeType: s.mime_type, data: Buffer.from(await data.arrayBuffer()).toString("base64") });
  }
  return { refs, images };
}

// ── Simulation ─────────────────────────────────────────────────────────

function safeError(err: unknown) {
  if (err instanceof AiResponseError) return "The model returned invalid output after retries.";
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) return "The model call timed out.";
  return "The model call failed.";
}

async function simulate(run: RunRow): Promise<"done" | "cancelled"> {
  const a = adminClient();
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  const questions = new Map(cfg.questions.map((q) => [q.position, q]));
  const stimuli = await loadStimuli(run, cfg);
  const deadline = new Date(run.created_at).getTime() + RUN_DEADLINE_MS;

  const { data: items, error } = await a
    .from("simulation_responses")
    .select("*")
    .eq("run_id", run.id)
    .eq("owner_id", run.owner_id)
    .order("question_position");
  if (error) throw new Error(error.message);

  const snapshotIds = [...new Set(items.map((i) => i.persona_snapshot_id))];
  const { data: snapshots, error: snapErr } = await a
    .from("persona_snapshots")
    .select("id, profile")
    .in("id", snapshotIds)
    .eq("owner_id", run.owner_id);
  if (snapErr) throw new Error(snapErr.message);
  const profiles = new Map(snapshots.map((s) => [s.id, personaProfile.parse(s.profile)]));

  const groups = snapshotIds.map((id) => items.filter((i) => i.persona_snapshot_id === id));
  let cancelled = false;

  const refreshProgress = async () => {
    const count = async (status: string) =>
      (await a.from("simulation_responses").select("id", { count: "exact", head: true }).eq("run_id", run.id).eq("status", status)).count ?? 0;
    const [done, failed] = await Promise.all([count("completed"), count("failed")]);
    await patchRun(run, { progress_done: done, progress_failed: failed });
  };

  const cancelRequested = async () => {
    const { data } = await a.from("simulation_runs").select("cancel_requested").eq("id", run.id).single();
    return Boolean(data?.cancel_requested);
  };

  // Each persona answers its questions in order (so it can stay consistent with
  // its own earlier answers); personas run in parallel.
  const runPersona = async (group: ResponseRow[]) => {
    const persona = profiles.get(group[0].persona_snapshot_id)!;
    const previous: { question: string; response: string }[] = [];
    for (const item of group) {
      const question = questions.get(item.question_position)!;
      if (item.status === "completed") {
        previous.push({ question: question.text, response: item.response ?? "" });
        continue;
      }
      if (item.status === "failed") continue;
      if (cancelled || (await cancelRequested())) {
        cancelled = true;
        return;
      }
      if (Date.now() > deadline) {
        await a
          .from("simulation_responses")
          .update({ status: "failed", error: "The run exceeded its time limit." })
          .eq("id", item.id)
          .eq("owner_id", run.owner_id);
        continue;
      }
      const { data: claimed } = await a
        .from("simulation_responses")
        .update({ status: "running", claimed_at: new Date().toISOString() })
        .eq("id", item.id)
        .eq("owner_id", run.owner_id)
        .eq("status", "pending")
        .select("id");
      if (!claimed?.length) continue;

      let attempts = item.attempts;
      let lastError: unknown = null;
      let saved = false;
      while (attempts < config.limits.maxAttempts && !saved) {
        attempts++;
        const started = Date.now();
        try {
          const result = await simulateResponse(
            { config: cfg, persona, question: question.text, previous, stimuli: stimuli.refs },
            stimuli.images,
          );
          const flags = checkResponse(result.data, persona, cfg.project.research_language);
          const { error: saveErr } = await a
            .from("simulation_responses")
            .update({
              status: "completed",
              attempts,
              response: result.data.response,
              reasoning: result.data.reasoning,
              relevant_traits: result.data.relevant_traits,
              concerns: result.data.concerns,
              sentiment: result.data.sentiment,
              self_reported_confidence: result.data.self_reported_confidence,
              missing_information: result.data.missing_information,
              stimulus_refs: result.data.stimulus_refs,
              flags,
              raw_output: result.raw as never,
              model: result.model,
              prompt_version: result.promptVersion,
              duration_ms: Date.now() - started,
              completed_at: new Date().toISOString(),
              error: null,
            })
            .eq("id", item.id)
            .eq("owner_id", run.owner_id);
          if (saveErr) throw new Error(saveErr.message);
          previous.push({ question: question.text, response: result.data.response });
          saved = true;
        } catch (err) {
          if (err instanceof AiUnavailableError) throw err;
          lastError = err;
          console.warn("[run-worker] attempt failed", item.id, err instanceof Error ? err.name : "unknown");
          await a.from("simulation_responses").update({ attempts }).eq("id", item.id).eq("owner_id", run.owner_id);
          if (attempts < config.limits.maxAttempts) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempts));
        }
      }
      if (!saved) {
        await a
          .from("simulation_responses")
          .update({ status: "failed", attempts, error: safeError(lastError) })
          .eq("id", item.id)
          .eq("owner_id", run.owner_id);
      }
      await refreshProgress();
    }
  };

  const queue = [...groups];
  await Promise.all(
    Array.from({ length: Math.min(config.limits.simulationConcurrency, queue.length) }, async () => {
      while (queue.length && !cancelled) await runPersona(queue.shift()!);
    }),
  );
  await refreshProgress();
  return cancelled ? "cancelled" : "done";
}

// ── Analysis & report ──────────────────────────────────────────────────

export async function analyzeRun(run: RunRow) {
  const a = adminClient();
  const owner = run.owner_id;
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  await patchRun(run, { status: "analyzing", analysis_status: "running", analysis_error: null });
  const stimuli = await loadStimuli(run, cfg);

  const { data: rows, error } = await a
    .from("simulation_responses")
    .select("*")
    .eq("run_id", run.id)
    .eq("owner_id", owner)
    .order("question_position");
  if (error) throw new Error(error.message);
  // Attempts stopped by the site's bot protection say nothing about usability.
  const completed = rows.filter((r) => r.status === "completed" && r.response && r.task_outcome !== "blocked");
  if (cfg.target && !completed.length && rows.some((r) => r.task_outcome === "blocked")) {
    await patchRun(run, {
      status: "failed",
      analysis_status: "failed",
      error: storedText(cfg.project.research_language).allBlocked,
      finished_at: new Date().toISOString(),
    });
    return;
  }
  if (!completed.length) {
    await patchRun(run, {
      status: "failed",
      analysis_status: "failed",
      error: "No simulated responses completed, so there is nothing to analyse.",
      finished_at: new Date().toISOString(),
    });
    return;
  }

  const names = new Map(cfg.participants.map((p) => [p.snapshot_id, p.name]));
  const { data: snaps } = await a.from("persona_snapshots").select("id, profile").in("id", [...names.keys()]).eq("owner_id", owner);
  const profiles = new Map((snaps ?? []).map((s) => [s.id, personaProfile.parse(s.profile)]));
  const questionText = new Map(cfg.questions.map((q) => [q.position, q.text]));

  // 1. Quality flags: AI persona-consistency audit + deterministic repetition check.
  const flagsById = new Map<string, ResponseFlag[]>(
    rows.map((r) => [r.id, ((r.flags as ResponseFlag[]) ?? []).filter((f) => !["out_of_character", "contradiction", "invented_facts", "repetitive"].includes(f.code))]),
  );
  // The persona-consistency audit applies to interview answers, not recorded browser attempts.
  for (const [snapshotId, profile] of cfg.target ? [] : profiles) {
    const answers = completed.filter((r) => r.persona_snapshot_id === snapshotId);
    if (!answers.length) continue;
    try {
      const refToId = new Map(answers.map((r, i) => [`A${i + 1}`, r.id]));
      const result = await evaluatePersonaAnswers(
        {
          persona: profile,
          answers: answers.map((r, i) => ({ ref: `A${i + 1}`, question: questionText.get(r.question_position) ?? "", response: r.response! })),
          stimuli: stimuli.refs,
          language: cfg.project.research_language,
        },
        stimuli.images,
      );
      for (const [ref, flags] of result.flags) {
        const id = refToId.get(ref)!;
        flagsById.set(id, [...(flagsById.get(id) ?? []), ...flags]);
      }
    } catch (err) {
      if (err instanceof AiUnavailableError) throw err;
      console.warn("[run-worker] persona evaluation failed", err instanceof Error ? err.name : "unknown");
    }
  }
  const ruleInput: RuleResponse[] = rows.map((r) => ({
    id: r.id,
    persona_snapshot_id: r.persona_snapshot_id,
    persona: names.get(r.persona_snapshot_id) ?? "Participant",
    question_position: r.question_position,
    status: r.status,
    response: r.response,
    missing_information: r.missing_information,
    flags: flagsById.get(r.id) ?? [],
  }));
  for (const [id, flag] of repetitionFlags(ruleInput, cfg.project.research_language)) {
    flagsById.set(id, [...(flagsById.get(id) ?? []), flag]);
  }
  for (const r of rows) {
    const flags = flagsById.get(r.id) ?? [];
    if (JSON.stringify(flags) !== JSON.stringify(r.flags)) {
      await a.from("simulation_responses").update({ flags }).eq("id", r.id).eq("owner_id", owner);
    }
  }
  for (const r of ruleInput) r.flags = flagsById.get(r.id) ?? [];

  // 2. Findings: deterministic rules + AI analysis (evidence-checked).
  const snapshotOf = new Map(rows.map((r) => [r.id, r.persona_snapshot_id]));
  const personasFor = (ids: string[]) => [...new Set(ids.map((id) => snapshotOf.get(id)!).filter(Boolean))];

  const findings: {
    type: string;
    title: string;
    observation: string;
    interpretation: string | null;
    recommendation: string | null;
    importance: string;
    evidence_response_ids: string[];
    persona_snapshot_ids: string[];
    source: "ai" | "rule";
    model: string | null;
    prompt_version: string | null;
  }[] = [];

  let analysisError: string | null = null;
  try {
    const refToId = new Map(completed.map((r, i) => [`R${i + 1}`, r.id]));
    const analysisInput: Parameters<typeof analyzeResponses>[0] = {
      config: cfg,
      personas: [...profiles].map(([id, p]) => ({ name: names.get(id) ?? p.name, summary: personaSummary(p) })),
      responses: completed.map((r, i) => ({
        ref: `R${i + 1}`,
        persona: names.get(r.persona_snapshot_id) ?? "Participant",
        question_position: r.question_position,
        response: r.response!,
        concerns: r.concerns,
        sentiment: r.sentiment,
        missing_information: r.missing_information,
        flags: (flagsById.get(r.id) ?? []).map((f) => f.code),
        stimulus_refs: r.stimulus_refs,
      })),
      stimuli: stimuli.refs,
    };
    const result = await analyzeResponses(analysisInput);
    if (result.repaired) console.warn("[run-worker] ungrounded findings removed after retries:", result.repaired.slice(0, 200));
    const audit = await auditFindings(result.data, analysisInput);
    if (audit.revised || audit.removed) console.info(`[run-worker] finding audit: ${audit.revised} revised, ${audit.removed} removed`);
    for (const f of audit.findings) {
      const evidence = [...new Set(f.evidence.map((ref) => refToId.get(ref)!).filter(Boolean))];
      if (!evidence.length) continue; // never keep a finding without evidence
      findings.push({
        type: f.type,
        title: f.title,
        observation: f.observation,
        interpretation: f.interpretation,
        recommendation: f.recommendation,
        importance: f.importance,
        evidence_response_ids: evidence,
        persona_snapshot_ids: personasFor(evidence),
        source: "ai",
        model: result.model,
        prompt_version: result.promptVersion,
      });
    }
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    analysisError = `AI analysis failed: ${safeError(err)} Rule-based findings are shown; retry the analysis to add AI findings.`;
  }
  const rules = ruleFindings(cfg, ruleInput);
  let uxIssues: { issues: UxIssue[]; unfinished: UxUnfinishedAttempt[] } | undefined;
  if (cfg.target) {
    const { data: steps } = await a
      .from("browser_steps")
      .select("response_id, step_index, action_type, target_description, value, url_before, url_after, outcome, error, ai_thought, ai_confusion, screenshot_path")
      .eq("run_id", run.id)
      .eq("owner_id", owner);
    rules.push(
      ...usabilityFindings(
        cfg,
        rows
          .filter((r) => r.task_outcome !== "blocked")
          .map((r) => ({ id: r.id, persona: names.get(r.persona_snapshot_id) ?? "Participant", question_position: r.question_position, task_outcome: r.task_outcome })),
        steps ?? [],
      ),
    );
    if (!analysisError) {
      try {
        uxIssues = await findUxIssues(run, cfg, rows, steps ?? [], profiles, names);
      } catch (err) {
        if (err instanceof AiUnavailableError) throw err;
        analysisError = `Usability issue analysis failed: ${safeError(err)} Retry the analysis to generate the report.`;
      }
    }
  }
  for (const f of rules) {
    findings.push({
      ...f,
      interpretation: null,
      persona_snapshot_ids: personasFor(f.evidence_response_ids),
      source: "rule",
      model: null,
      prompt_version: null,
    });
  }

  await a.from("research_findings").delete().eq("run_id", run.id).eq("owner_id", owner);
  const { data: saved, error: findErr } = await a
    .from("research_findings")
    .insert(findings.map((f, position) => ({ ...f, position, run_id: run.id, project_id: run.project_id, owner_id: owner })))
    .select();
  if (findErr) throw new Error(findErr.message);

  // 3. Report (only when AI findings exist; otherwise the analysis must be retried first).
  if (!analysisError) {
    try {
      await buildReport(run, cfg, saved, rows, profiles, uxIssues);
    } catch (err) {
      if (err instanceof AiUnavailableError) throw err;
      analysisError = `Report generation failed: ${safeError(err)} Retry the analysis to generate the report.`;
    }
  }

  await patchRun(run, {
    status: "completed",
    analysis_status: analysisError ? "failed" : "done",
    analysis_error: analysisError,
    finished_at: run.finished_at ?? new Date().toISOString(),
  });
}

// ── Usability issues ───────────────────────────────────────────────────

type IssueStep = {
  response_id: string;
  step_index: number;
  action_type: string;
  target_description: string | null;
  value: string | null;
  url_before: string | null;
  url_after: string | null;
  outcome: string;
  error: string | null;
  ai_thought: string | null;
  ai_confusion: string | null;
  screenshot_path: string | null;
};

const MAX_ISSUE_SCREENSHOTS = 6;

/**
 * Asks the model for the website's usability issues across all recorded attempts.
 * Evidence is checked against the recording; tester counts, pages and whether an
 * issue blocked anyone are derived from the cited steps, not from the model.
 */
async function findUxIssues(
  run: RunRow,
  cfg: ExperimentConfig,
  rows: ResponseRow[],
  steps: IssueStep[],
  profiles: Map<string, PersonaProfile>,
  names: Map<string, string>,
): Promise<{ issues: UxIssue[]; unfinished: UxUnfinishedAttempt[] }> {
  const attemptRows = rows.filter((r) => r.task_outcome && r.task_outcome !== "cancelled" && r.task_outcome !== "blocked");
  if (!attemptRows.length) return { issues: [], unfinished: [] };
  const stepsOf = (id: string) => steps.filter((s) => s.response_id === id).sort((x, y) => x.step_index - y.step_index);
  const attempts = attemptRows.map((r, i) => ({
    ref: `A${i + 1}`,
    persona: names.get(r.persona_snapshot_id) ?? "Participant",
    task_position: r.question_position,
    outcome: r.task_outcome!,
    steps: stepsOf(r.id).map((s) => ({
      n: s.step_index + 1,
      action: [s.action_type, s.target_description, s.value ? `"${s.value}"` : null].filter(Boolean).join(" "),
      page: pagePath(s.url_before),
      outcome: s.outcome,
      thought: s.ai_thought,
      confusion: s.ai_confusion,
      error: s.error,
    })),
  }));

  // Screenshots of where attempts stopped, then of steps where a tester noted confusion.
  const picks: { ref: string; path: string }[] = [];
  const pick = (ref: string, s: IssueStep | undefined) => {
    if (s?.screenshot_path && picks.length < MAX_ISSUE_SCREENSHOTS && !picks.some((p) => p.path === s.screenshot_path)) picks.push({ ref: `${ref}#${s.step_index + 1}`, path: s.screenshot_path });
  };
  attemptRows.forEach((r, i) => {
    if (UNFINISHED_OUTCOMES.includes(r.task_outcome!)) pick(attempts[i].ref, [...stepsOf(r.id)].reverse().find((s) => s.screenshot_path));
  });
  attemptRows.forEach((r, i) => stepsOf(r.id).filter((s) => s.ai_confusion).forEach((s) => pick(attempts[i].ref, s)));
  const screenshots: { step: string }[] = [];
  const images: InlineImage[] = [];
  for (const p of picks) {
    if (!p.path.startsWith(`${run.owner_id}/`)) continue;
    const { data } = await adminClient().storage.from("browser-shots").download(p.path);
    if (!data) continue;
    screenshots.push({ step: p.ref });
    images.push({ mimeType: "image/jpeg", data: Buffer.from(await data.arrayBuffer()).toString("base64") });
  }

  const result = await analyzeUxIssues(
    {
      config: cfg,
      personas: cfg.participants.map((p) => {
        const profile = profiles.get(p.snapshot_id);
        return { name: p.name, summary: profile ? personaSummary(profile) : "" };
      }),
      attempts,
      screenshots,
    },
    images,
  );
  if (result.repaired) console.warn("[run-worker] ungrounded usability issues removed after retries:", result.repaired.slice(0, 200));

  const byRef = new Map(attempts.map((att, i) => [att.ref, attemptRows[i]]));
  const stepOf = (ref: string) => {
    const p = parseStepRef(ref);
    const r = p && byRef.get(p.attempt);
    const s = r && steps.find((x) => x.response_id === r.id && x.step_index === p!.n - 1);
    return r && s ? { response: r, step: s } : null;
  };
  const issues = result.data.issues.flatMap((issue): UxIssue[] => {
    const hits = [...new Set(issue.evidence)].map(stepOf).filter((h): h is NonNullable<typeof h> => Boolean(h));
    if (!hits.length) return [];
    const attemptsHit = [...new Map(hits.map((h) => [h.response.id, h.response])).values()];
    const blocked = attemptsHit.filter((r) => UNFINISHED_OUTCOMES.includes(r.task_outcome ?? "")).length;
    const quote = issue.quotes.map((q) => ({ q, hit: stepOf(q.step) })).find((x) => x.hit);
    return [
      {
        title: issue.title,
        severity: settleSeverity(issue.severity, blocked),
        category: issue.category,
        task_positions: [...new Set(attemptsHit.map((r) => r.question_position))].sort((x, y) => x - y),
        pages: [...new Set(hits.map((h) => pagePath(h.step.url_before)).filter(Boolean))].slice(0, 3),
        what_happened: issue.what_happened,
        quote: quote ? { text: quote.q.text, persona_snapshot_id: quote.hit!.response.persona_snapshot_id } : null,
        suggested_fix: issue.suggested_fix,
        evidence: hits.map((h) => ({ response_id: h.response.id, step_index: h.step.step_index })),
        testers: new Set(attemptsHit.map((r) => r.persona_snapshot_id)).size,
        blocked_attempts: blocked,
      },
    ];
  });
  // Unfinished attempts no issue cites: keep the analysis's reason, or mark them unexplained.
  const cited = new Set(issues.flatMap((i) => i.evidence.map((e) => e.response_id)));
  const reasons = new Map(result.data.other_explanations.map((e) => [e.attempt.trim(), e.reason]));
  const unfinished = attempts.flatMap((att, i): UxUnfinishedAttempt[] => {
    const r = attemptRows[i];
    if (!UNFINISHED_OUTCOMES.includes(r.task_outcome ?? "") || cited.has(r.id)) return [];
    return [{ response_id: r.id, reason: reasons.get(att.ref) ?? null }];
  });
  return { issues: sortIssues(issues), unfinished };
}

export function personaSummary(p: PersonaProfile) {
  return `${p.occupation}; ${p.experience_level}, ${p.technical_knowledge} technical knowledge, ${p.budget_sensitivity} budget sensitivity; motivated by ${p.motivations.slice(0, 2).join(", ")}; pain points: ${p.pain_points.slice(0, 2).join(", ")}`;
}

async function buildReport(
  run: RunRow,
  cfg: ExperimentConfig,
  findings: { id: string; type: string; title: string; observation: string; interpretation: string | null; recommendation: string | null; importance: string; persona_snapshot_ids: string[] }[],
  rows: ResponseRow[],
  profiles: Map<string, PersonaProfile>,
  uxIssues?: { issues: UxIssue[]; unfinished: UxUnfinishedAttempt[] },
) {
  const a = adminClient();
  const refToId = new Map(findings.map((f, i) => [`F${i + 1}`, f.id]));
  const completed = rows.filter((r) => r.status === "completed").length;
  const failed = rows.filter((r) => r.status === "failed").length;
  const flagged = rows.filter((r) => ((r.flags as ResponseFlag[]) ?? []).some((f) => f.code !== "missing_information")).length;

  const result = await generateReport({
    config: cfg,
    findings: findings.map((f, i) => ({
      ref: `F${i + 1}`,
      type: f.type,
      title: f.title,
      observation: f.observation,
      interpretation: f.interpretation,
      recommendation: f.recommendation,
      importance: f.importance,
      participants: f.persona_snapshot_ids.length,
    })),
    stats: { participants: cfg.participants.length, questions: cfg.questions.length, completed, failed, flagged },
  });
  const ids = (list: string[]) => list.map((r) => refToId.get(r)!).filter(Boolean);
  const points = (list: { text: string; findings: string[] }[]) => list.map((p) => ({ text: p.text, finding_ids: ids(p.findings) }));
  if (result.repaired) console.warn("[run-worker] overclaiming report statements removed after retries:", result.repaired.slice(0, 200));
  const out = result.data;

  const sections: ReportSections = {
    executive_summary: out.executive_summary,
    project_overview: cfg.project,
    research_objectives: {
      experiment_name: cfg.experiment.name,
      experiment_type: cfg.experiment.type,
      objective: cfg.experiment.objective,
      hypothesis: cfg.experiment.hypothesis,
      hypothesis_assessment: out.hypothesis_assessment,
      questions: cfg.questions.map((q) => q.text),
      evaluation_criteria: cfg.experiment.evaluation_criteria,
      stimuli: (cfg.stimuli ?? []).map((st) => ({ ref: st.ref, caption: st.caption })),
    },
    segments: cfg.participants.map((p) => {
      const profile = profiles.get(p.snapshot_id);
      return {
        snapshot_id: p.snapshot_id,
        name: p.name,
        version: p.version,
        occupation: profile?.occupation ?? "",
        experience_level: profile?.experience_level ?? "",
        technical_knowledge: profile?.technical_knowledge ?? "",
        budget_sensitivity: profile?.budget_sensitivity ?? "",
        key_motivation: profile?.motivations[0] ?? "",
        key_pain_point: profile?.pain_points[0] ?? "",
      };
    }),
    key_findings: points(out.key_findings),
    needs_and_pain_points: points(out.needs_and_pain_points),
    concept_evaluation: points(out.concept_evaluation),
    pricing_positioning: points(out.pricing_positioning),
    contradictions_and_risks: points(out.contradictions_and_risks),
    opportunities: points(out.opportunities),
    recommended_actions: out.recommended_actions.map((r) => ({ ...r, finding_ids: ids(r.findings) })),
    validation_plan: out.validation_plan.map((v) => ({ ...v, finding_ids: ids(v.findings) })),
    ...(uxIssues ? { ux_issues: uxIssues.issues, ux_unfinished: uxIssues.unfinished } : {}),
  };

  // The current run is still "analyzing", so it is not part of this count.
  const { count: earlierRuns } = await a
    .from("simulation_runs")
    .select("id", { count: "exact", head: true })
    .eq("experiment_id", run.experiment_id)
    .eq("owner_id", run.owner_id)
    .eq("status", "completed");
  const single = findings.filter((f) => f.persona_snapshot_ids.length === 1).length;
  const t = storedText(cfg.project.research_language);
  const warnings: string[] = [];
  if (cfg.participants.length < 5) warnings.push(t.fewParticipants(cfg.participants.length));
  if (failed) warnings.push(t.failedResponses(failed));
  if (flagged) warnings.push(t.flaggedResponses(flagged));
  if (single) warnings.push(t.singleSource(single));
  const runsOfExperiment = (earlierRuns ?? 0) + 1;
  if (runsOfExperiment < 2) warnings.push(t.singleRun);
  if (cfg.experiment.type === "pricing_exploration") warnings.push(t.pricingWarning);
  if (cfg.target) warnings.push(t.usabilityWarning);
  const blocked = rows.filter((r) => r.task_outcome === "blocked").length;
  if (blocked) warnings.push(t.blockedWarning(blocked, rows.filter((r) => r.task_outcome && r.task_outcome !== "cancelled").length));

  const limitations: ReportLimitations = {
    participants: cfg.participants.length,
    questions: cfg.questions.length,
    responses_completed: completed,
    responses_failed: failed,
    responses_flagged: flagged,
    runs_of_experiment: runsOfExperiment,
    single_perspective_findings: single,
    warnings,
    disclaimer: SYNTHETIC_DISCLAIMER,
  };

  const { data: existing } = await a.from("research_reports").select("id, version").eq("run_id", run.id).eq("owner_id", run.owner_id).maybeSingle();
  const row = {
    run_id: run.id,
    project_id: run.project_id,
    owner_id: run.owner_id,
    title: storedText(cfg.project.research_language).reportTitle(cfg.experiment.name, run.run_number),
    sections: sections as never,
    limitations: limitations as never,
    generated_by: (result.provider === "mock" ? "mock" : "ai") as "ai" | "mock",
    model: result.model,
    prompt_version: result.promptVersion,
    is_demo: run.is_demo,
    version: (existing?.version ?? 0) + 1,
  };
  const { error } = existing
    ? await a.from("research_reports").update(row).eq("id", existing.id).eq("owner_id", run.owner_id)
    : await a.from("research_reports").insert(row);
  if (error) throw new Error(error.message);
}
