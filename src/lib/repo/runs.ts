import "server-only";
import { assertWithinAiBudget, assertWithinTaskAttempts } from "@/lib/ai/usage";
import { activeModel } from "@/lib/ai/gemini-client";
import { simulationPrompt } from "@/lib/ai/prompts/simulation.v2";
import { researchAnalysisPrompt } from "@/lib/ai/prompts/research-analysis.v3";
import { reportGenerationPrompt } from "@/lib/ai/prompts/report-generation.v2";
import { responseEvaluationPrompt } from "@/lib/ai/prompts/response-evaluation.v2";
import { browserPlannerPrompt, browserVerifierPrompt } from "@/lib/ai/prompts/browser.v1";
import { isUsability, type ResearchLanguage } from "@/lib/domain";
import type { Session } from "@/lib/auth";
import { config } from "@/lib/config";
import { ACTIVE_RUN_STATUSES, type BrowserStepRow, type ExperimentConfig, type RunRow } from "@/lib/db/types";
import { must } from "@/lib/db/util";
import { ConflictError, InputError, LimitError } from "@/lib/errors";
import { compareRuns } from "@/lib/research/compare";
import { preflightStartUrl } from "@/lib/security/preflight";
import type { Db } from "@/lib/supabase/server";
import { getExperiment } from "./experiments";
import { ensureSnapshot } from "./personas";
import { getTestSession, isUsable } from "./test-sessions";

const promptVersion = (p: { id: string; version: string }) => `${p.id}@${p.version}`;

/**
 * Validates the experiment, freezes its configuration and persona snapshots,
 * and creates the run with one pending item per participant × question.
 * Execution happens in the background worker.
 */
export async function createRun({ db }: Session, experimentId: string): Promise<RunRow> {
  const { provider, model } = activeModel();
  const { experiment, questions, participantIds } = await getExperiment(db, experimentId);
  const project = experiment.projects!;
  if (project.status === "archived") throw new ConflictError("This project is archived. Restore it to run experiments.");
  if (!questions.length) throw new InputError("Add at least one research question before running.");
  if (!participantIds.length) throw new InputError("Select at least one synthetic participant before running.");
  if (participantIds.length > config.limits.maxParticipants) {
    throw new LimitError(`An experiment can have at most ${config.limits.maxParticipants} participants`);
  }
  if (questions.length > config.limits.maxQuestions) {
    throw new LimitError(`An experiment can have at most ${config.limits.maxQuestions} questions`);
  }
  const usability = isUsability(experiment.type);
  if (usability) {
    if (!project.test_url || !project.test_authorized_at || !project.test_allowed_domains.length) {
      throw new InputError("Set the project's authorized test website before running a usability test.");
    }
    const missing = questions.find((q) => !q.success_criteria?.trim());
    if (missing) throw new InputError(`Task ${missing.position + 1} needs a completion condition.`);
    if (experiment.use_test_session) {
      if (!isUsable(await getTestSession(db, project.id))) {
        throw new InputError("This test starts logged in, but the saved test login is missing or expired. Record it on the project page.");
      }
    } else {
      // Logged-in tests may legitimately redirect anonymous visitors to a login page.
      const preflight = await preflightStartUrl(project.test_url, project.test_allowed_domains, { accessToken: project.test_access_token });
      if (!preflight.ok) throw new InputError(`The test website can't be opened: ${preflight.reason}`);
    }
  }
  await assertWithinAiBudget(db);
  if (usability) await assertWithinTaskAttempts(db, participantIds.length * questions.length);
  const { count: active } = await db
    .from("simulation_runs")
    .select("id", { count: "exact", head: true })
    .in("status", ACTIVE_RUN_STATUSES);
  if ((active ?? 0) >= config.limits.maxConcurrentRuns) {
    throw new LimitError(`You already have ${active} simulations running. Wait for one to finish before starting another.`);
  }

  const personas = must(await db.from("synthetic_users").select("*").in("id", participantIds).order("created_at"), "personas");
  const stimuli = must(
    await db.from("experiment_stimuli").select("*").eq("experiment_id", experimentId).order("position").order("created_at"),
    "screens",
  );
  const snapshots = await Promise.all(personas.map((p) => ensureSnapshot(db, p)));

  const cfg: ExperimentConfig = {
    experiment: {
      id: experiment.id,
      name: experiment.name,
      type: experiment.type,
      objective: experiment.objective,
      hypothesis: experiment.hypothesis,
      additional_context: experiment.additional_context,
      evaluation_criteria: experiment.evaluation_criteria,
    },
    project: {
      name: project.name,
      description: project.description,
      industry: project.industry,
      target_market: project.target_market,
      target_audience: project.target_audience,
      problem_statement: project.problem_statement,
      product_stage: project.product_stage,
      research_language: project.research_language as ResearchLanguage,
    },
    questions: questions.map((q) => ({ id: q.id, position: q.position, text: q.text, success_criteria: q.success_criteria })),
    participants: personas.map((p, i) => ({ synthetic_user_id: p.id, snapshot_id: snapshots[i].id, version: p.version, name: p.name })),
    target: usability
      ? {
          url: project.test_url!,
          allowed_domains: project.test_allowed_domains,
          max_steps_per_task: experiment.max_steps_per_task,
          use_session: experiment.use_test_session,
          auto_approve: project.test_auto_approve,
        }
      : undefined,
    stimuli: (usability ? [] : stimuli).map((st, i) => ({
      id: st.id,
      ref: `S${i + 1}`,
      caption: st.caption,
      storage_path: st.storage_path,
      mime_type: st.mime_type,
    })),
  };

  const { data: last } = await db
    .from("simulation_runs")
    .select("run_number")
    .eq("experiment_id", experimentId)
    .order("run_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const insert = await db
    .from("simulation_runs")
    .insert({
      project_id: project.id,
      experiment_id: experimentId,
      run_number: (last?.run_number ?? 0) + 1,
      provider,
      model,
      is_demo: provider === "mock",
      runner: usability ? "browser" : "server",
      prompt_versions: {
        ...(usability
          ? { browser_planner: promptVersion(browserPlannerPrompt), browser_verifier: promptVersion(browserVerifierPrompt) }
          : { simulation: promptVersion(simulationPrompt) }),
        evaluation: promptVersion(responseEvaluationPrompt),
        analysis: promptVersion(researchAnalysisPrompt),
        report: promptVersion(reportGenerationPrompt),
      },
      experiment_config: cfg as never,
      progress_total: personas.length * questions.length,
    })
    .select()
    .single();
  if (insert.error?.code === "23505") throw new ConflictError("Another run of this experiment was just started. Refresh the page.");
  const run = must(insert, "run");

  const responses = await db
    .from("simulation_responses")
    .insert(
      cfg.participants.flatMap((p) =>
        cfg.questions.map((q) => ({
          run_id: run.id,
          synthetic_user_id: p.synthetic_user_id,
          persona_snapshot_id: p.snapshot_id,
          question_id: q.id,
          question_position: q.position,
        })),
      ),
    )
    .select("id");
  // A run without its responses would sit in the queue forever.
  if (responses.error) await db.from("simulation_runs").delete().eq("id", run.id);
  must(responses, "responses");
  return run;
}

export async function listRuns(db: Db, opts: { projectId?: string; experimentId?: string; limit?: number } = {}) {
  let q = db
    .from("simulation_runs")
    .select("*, research_experiments(name, type), projects(name)")
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  if (opts.experimentId) q = q.eq("experiment_id", opts.experimentId);
  return must(await q, "runs");
}

export async function getRun(db: Db, id: string) {
  return must(await db.from("simulation_runs").select("*").eq("id", id).single(), "run");
}

export async function getRunDetail(db: Db, id: string) {
  const [run, responses, findings, report, decisions] = await Promise.all([
    db.from("simulation_runs").select("*, research_experiments(name, type), projects(name, is_demo)").eq("id", id).single(),
    db.from("simulation_responses").select("*").eq("run_id", id).order("question_position"),
    db.from("research_findings").select("*").eq("run_id", id).order("position"),
    db.from("research_reports").select("id, version, generated_by, updated_at").eq("run_id", id).maybeSingle(),
    db.from("decision_actions").select("id, finding_id, title, status"),
  ]);
  const findingRows = must(findings, "findings");
  const findingIds = new Set(findingRows.map((f) => f.id));
  const runRow = must(run, "run");
  const responseRows = must(responses, "responses");

  const { steps, liveShots } = runRow.runner === "browser" ? await loadBrowserEvidence(db, id, responseRows) : { steps: [], liveShots: {} };

  return {
    run: runRow,
    responses: responseRows,
    findings: findingRows,
    report: report.data ?? null,
    decisions: must(decisions, "decisions").filter((d) => d.finding_id && findingIds.has(d.finding_id)),
    steps,
    liveShots,
  };
}
export type RunDetail = Awaited<ReturnType<typeof getRunDetail>>;

export type BrowserStepView = BrowserStepRow & { screenshot_url: string | null };

/** Recorded browser steps of a usability run, with short-lived screenshot URLs. */
export async function loadBrowserEvidence(db: Db, runId: string, responses: { id: string; live_screenshot_path: string | null }[]) {
  const stepRows = must(await db.from("browser_steps").select("*").eq("run_id", runId).order("step_index"), "steps");
  // Paths starting with "/" are the demo recording's static files, served by the app itself.
  const paths = [
    ...new Set([...stepRows.map((s) => s.screenshot_path), ...responses.map((r) => r.live_screenshot_path)].filter((p): p is string => Boolean(p) && !p!.startsWith("/"))),
  ];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await db.storage.from("browser-shots").createSignedUrls(paths, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  const steps: BrowserStepView[] = stepRows.map((s) => ({
    ...s,
    screenshot_url: s.screenshot_path?.startsWith("/") ? s.screenshot_path : s.screenshot_path ? (urls.get(s.screenshot_path) ?? null) : null,
  }));
  const liveShots: Record<string, string> = {};
  for (const r of responses) if (r.live_screenshot_path && urls.has(r.live_screenshot_path)) liveShots[r.id] = urls.get(r.live_screenshot_path)!;
  return { steps, liveShots };
}

export async function requestCancel({ db }: Session, id: string) {
  const run = await getRun(db, id);
  if (!ACTIVE_RUN_STATUSES.includes(run.status as never)) throw new ConflictError("This run is not running.");
  if (run.status === "analyzing") throw new ConflictError("Simulation already finished; analysis cannot be cancelled.");
  return must(
    await db.from("simulation_runs").update({ cancel_requested: true }).eq("id", id).select().single(),
    "run",
  );
}

export async function deleteRun({ db }: Session, id: string) {
  const run = await getRun(db, id);
  if (ACTIVE_RUN_STATUSES.includes(run.status as never)) throw new ConflictError("Cancel the run before deleting it.");
  must(await db.from("simulation_runs").delete().eq("id", id).select("id").single(), "run");
}

/** Compares this run with the previous completed run of the same experiment, if there is one. */
export async function compareWithPrevious(db: Db, run: RunRow) {
  const { data: previous } = await db
    .from("simulation_runs")
    .select("id, run_number")
    .eq("experiment_id", run.experiment_id)
    .eq("status", "completed")
    .lt("run_number", run.run_number)
    .order("run_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!previous) return null;
  const load = async (runId: string) => {
    const [f, r] = await Promise.all([
      db.from("research_findings").select("id, type, title, observation").eq("run_id", runId),
      db.from("simulation_responses").select("question_position, sentiment, status").eq("run_id", runId),
    ]);
    return { findings: must(f, "findings"), responses: must(r, "responses") };
  };
  const [a, b] = await Promise.all([load(previous.id), load(run.id)]);
  return { previous, comparison: compareRuns(a, b) };
}
