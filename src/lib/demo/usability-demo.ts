import "server-only";
import type { Session } from "@/lib/auth";
import type { ExperimentConfig } from "@/lib/db/types";
import { must } from "@/lib/db/util";
import type { PersonaProfile } from "@/lib/domain";
import { ensureSnapshot } from "@/lib/repo/personas";
import { adminClient } from "@/lib/supabase/admin";
import recording from "./usability-demo.json";

/*
 * Usability-test demo: a recorded copy of a real SyntheticLab run (live Gemini) on Sauce Labs'
 * public practice shop, which has deliberate bugs. Loading it copies the recording into the
 * user's workspace; nothing is run. Every row is marked is_demo, the run's provider is "demo",
 * and the run config carries `recorded`, so the UI says it is a recording and when it was made.
 * Screenshots are static files under /public/demo/sauce-demo.
 */

const SHOTS = "/demo/sauce-demo/";

/** Replaces {{E}}, {{Q0}}, {{U0}}, {{S0}}, {{R0-1}} and {{F0}} placeholders with this copy's ids. */
function fill<T>(value: unknown, ids: Record<string, string>): T {
  return JSON.parse(JSON.stringify(value).replace(/\{\{([A-Z][0-9-]*)\}\}/g, (m, key: string) => ids[key] ?? m)) as T;
}

export async function seedUsabilityDemo(session: Session) {
  const { db, userId } = session;
  const src = recording.config as unknown as ExperimentConfig;
  const project = must(
    await db
      .from("projects")
      .insert({
        name: "Sauce Demo shop",
        description:
          "Sauce Labs' public practice shop. Its problem_user account has deliberate bugs. This demo is a recorded copy of a real SyntheticLab usability test.",
        industry: "E-commerce",
        target_market: "Global",
        target_audience: "Online shoppers",
        problem_statement: "Shoppers abandon purchases when finding, sorting or viewing products is confusing or broken.",
        product_stage: "launched",
        research_language: "en",
        research_objectives: ["Check whether shoppers can log in, sort products, add to cart and view a product page"],
        test_url: src.target!.url,
        test_allowed_domains: src.target!.allowed_domains,
        test_authorized_at: new Date().toISOString(),
        test_authorization_note: "Public practice site published by Sauce Labs for test automation (demo).",
        is_demo: true,
      })
      .select()
      .single(),
    "project",
  );
  const personas = must(
    await db
      .from("synthetic_users")
      .insert((recording.personas as PersonaProfile[]).map((p) => ({ ...p, project_id: project.id, source: "demo", is_demo: true })))
      .select(),
    "personas",
  );
  const byName = new Map(personas.map((p) => [p.name, p]));
  const ordered = src.participants.map((p) => byName.get(p.name)!);
  const snapshots = await Promise.all(ordered.map((p) => ensureSnapshot(db, p)));

  const experiment = must(
    await db
      .from("research_experiments")
      .insert({
        project_id: project.id,
        name: src.experiment.name,
        type: "usability_test",
        objective: src.experiment.objective,
        hypothesis: src.experiment.hypothesis,
        additional_context: src.experiment.additional_context,
        evaluation_criteria: src.experiment.evaluation_criteria,
        max_steps_per_task: src.target!.max_steps_per_task,
        is_demo: true,
      })
      .select()
      .single(),
    "experiment",
  );
  const questions = must(
    await db
      .from("experiment_questions")
      .insert(src.questions.map((q) => ({ experiment_id: experiment.id, position: q.position, text: q.text, success_criteria: q.success_criteria })))
      .select()
      .order("position"),
    "questions",
  );
  must(
    await db
      .from("experiment_participants")
      .insert(ordered.map((p) => ({ experiment_id: experiment.id, synthetic_user_id: p.id })))
      .select("id"),
    "participants",
  );

  const ids: Record<string, string> = { E: experiment.id };
  questions.forEach((q) => (ids[`Q${q.position}`] = q.id));
  ordered.forEach((p, i) => (ids[`U${i}`] = p.id));
  snapshots.forEach((s, i) => (ids[`S${i}`] = s.id));

  const cfg: ExperimentConfig = {
    ...fill<ExperimentConfig>(src, ids),
    project: { ...src.project, name: project.name, research_language: "en" },
    participants: ordered.map((p, i) => ({ synthetic_user_id: p.id, snapshot_id: snapshots[i].id, version: p.version, name: p.name })),
    recorded: { date: recording.recorded_at, model: recording.model, site: "saucedemo.com" },
  };
  const now = new Date().toISOString();
  const run = must(
    await db
      .from("simulation_runs")
      .insert({
        project_id: project.id,
        experiment_id: experiment.id,
        run_number: 1,
        status: "completed",
        runner: "browser",
        provider: "demo",
        model: recording.model,
        prompt_versions: { ...recording.prompt_versions, note: `Recorded copy of a real run on ${recording.recorded_at}; nothing was executed for this account.` },
        experiment_config: cfg as never,
        progress_total: recording.responses.length,
        progress_done: recording.responses.length,
        analysis_status: "done",
        started_at: now,
        finished_at: now,
        heartbeat_at: now,
        is_demo: true,
      })
      .select()
      .single(),
    "run",
  );

  const responses = must(
    await db
      .from("simulation_responses")
      .insert(
        recording.responses.map((r) => ({
          run_id: run.id,
          synthetic_user_id: ordered[r.persona].id,
          persona_snapshot_id: snapshots[r.persona].id,
          question_id: ids[`Q${r.question_position}`],
          question_position: r.question_position,
          status: r.status,
          task_outcome: r.task_outcome,
          steps_taken: r.steps_taken,
          attempts: 1,
          response: r.response,
          reasoning: r.reasoning,
          concerns: r.concerns,
          sentiment: r.sentiment,
          self_reported_confidence: r.self_reported_confidence,
          missing_information: r.missing_information,
          flags: r.flags,
          model: r.model,
          prompt_version: r.prompt_version,
          completed_at: now,
        })),
      )
      .select("id, question_position, persona_snapshot_id"),
    "responses",
  );
  for (const r of recording.responses) {
    ids[`R${r.key}`] = responses.find((x) => x.question_position === r.question_position && x.persona_snapshot_id === snapshots[r.persona].id)!.id;
  }

  // Recorded steps are written by the worker in real runs, so only the service role may insert them.
  const { error: stepError } = await adminClient()
    .from("browser_steps")
    .insert(
      recording.steps.map((s) => ({
        owner_id: userId,
        run_id: run.id,
        response_id: ids[`R${s.response}`],
        step_index: s.step_index,
        action_type: s.action_type,
        target_description: s.target_description,
        value: s.value,
        url_before: s.url_before,
        url_after: s.url_after,
        outcome: s.outcome,
        error: s.error,
        ai_thought: s.ai_thought,
        ai_confusion: s.ai_confusion,
        screenshot_path: s.screenshot ? SHOTS + s.screenshot : null,
        duration_ms: s.duration_ms,
      })),
    );
  if (stepError) throw new Error(stepError.message);

  const findings = must(
    await db
      .from("research_findings")
      .insert(
        fill<typeof recording.findings>(recording.findings, ids).map((f) => ({
          run_id: run.id,
          project_id: project.id,
          position: f.position,
          type: f.type,
          title: f.title,
          observation: f.observation,
          interpretation: f.interpretation,
          recommendation: f.recommendation,
          importance: f.importance,
          evidence_response_ids: f.evidence_response_ids,
          persona_snapshot_ids: f.persona_snapshot_ids,
          source: f.source,
          model: f.model,
          prompt_version: f.prompt_version,
        })),
      )
      .select("id, position"),
    "findings",
  );
  recording.findings.forEach((f, i) => (ids[`F${i}`] = findings.find((x) => x.position === f.position)!.id));

  const report = fill<typeof recording.report>(recording.report, ids);
  must(
    await db
      .from("research_reports")
      .insert({
        run_id: run.id,
        project_id: project.id,
        title: report.title,
        sections: report.sections as never,
        limitations: report.limitations as never,
        generated_by: "demo",
        model: report.model,
        prompt_version: report.prompt_version,
        is_demo: true,
      })
      .select("id")
      .single(),
    "report",
  );
  const firstIssue = report.sections.ux_issues?.[0];
  if (firstIssue) {
    must(
      await db
        .from("decision_actions")
        .insert({
          project_id: project.id,
          title: `Fix: ${firstIssue.title}`,
          description: firstIssue.what_happened,
          next_step: firstIssue.suggested_fix,
          priority: "high",
          status: "in_progress",
          is_demo: true,
        })
        .select("id"),
      "decision",
    );
  }
  return project;
}
