import { compareIssues, type UxIssue, type UxSeverity } from "./ux-issues";

/*
 * Flow summary: puts the step reports of one flow run side by side. Everything here comes from
 * what the steps recorded (task outcomes, the testers' own final notes, each step's issues); it
 * adds no AI interpretation, so "where it broke" is quoted rather than guessed.
 */

export interface FlowStepInput {
  position: number;
  name: string;
  login_label: string | null;
  run: { id: string; status: string; run_number: number } | null;
  tasks: { position: number; text: string }[];
  attempts: { question_position: number; task_outcome: string | null; response: string | null; persona_name: string }[];
  /** null while the step's report is not written yet. */
  issues: UxIssue[] | null;
  /** The same step's issues in the previous run of this flow, if that run got that far. */
  previousIssues: UxIssue[] | null;
}

export type FlowStepState = "waiting" | "running" | "passed" | "partial" | "not_run";
export type TaskState = "done" | "not_done" | "not_run";

export interface FlowStepSummary {
  position: number;
  name: string;
  login_label: string | null;
  run_id: string | null;
  state: FlowStepState;
  tasks: { position: number; text: string; state: TaskState; completed: number; attempts: number }[];
  tasks_done: number;
  issue_count: number | null;
}

export interface FlowBreak {
  step: number;
  step_name: string;
  task: number;
  task_text: string;
  /** The first unfinished attempt: who, how it ended, and their own final note (verbatim) when recorded. */
  tester: string | null;
  outcome: string | null;
  note: string | null;
}

export interface FlowSummary {
  steps: FlowStepSummary[];
  /** passed: every step's tasks were all completed; broke: a step did not complete all its tasks. */
  outcome: "in_progress" | "passed" | "broke";
  broke_at: FlowBreak | null;
  top_issues: (UxIssue & { step: number; step_name: string })[];
  /** Against the previous run of this flow, over the steps both runs reported on. */
  comparison: { new: number; recurring: number; not_seen: number } | null;
}

const DONE_STATUSES = new Set(["analyzing", "completed", "failed", "cancelled"]);
const SEVERITY_RANK: Record<UxSeverity, number> = { blocker: 0, major: 1, minor: 2 };

/** The tester's own last words, as the browser runner stores them in the attempt's response. */
export function finalNote(response: string | null) {
  if (!response) return null;
  const m = response.match(/^Participant's final note: "(.*)"$/m) ?? response.match(/^参加者の最後のコメント：「(.*)」$/m);
  return m?.[1] ?? null;
}

function stepState(step: FlowStepInput): FlowStepState {
  const status = step.run?.status;
  if (!status) return "not_run";
  if (status === "waiting") return "waiting";
  if (!DONE_STATUSES.has(status)) return "running";
  // Cancelled before any task ran, e.g. stopped by the flow after an earlier step.
  if (!step.attempts.some((a) => a.task_outcome && a.task_outcome !== "cancelled")) return "not_run";
  return step.tasks.every((t) => step.attempts.some((a) => a.question_position === t.position && a.task_outcome === "completed")) ? "passed" : "partial";
}

export function summarizeFlow(input: FlowStepInput[]): FlowSummary {
  const steps = [...input].sort((a, b) => a.position - b.position);
  let brokeAt: FlowBreak | null = null;
  const summaries: FlowStepSummary[] = steps.map((step) => {
    const state = stepState(step);
    const tasks = step.tasks.map((t) => {
      const tries = step.attempts.filter((a) => a.question_position === t.position && a.task_outcome && a.task_outcome !== "cancelled");
      const completed = tries.filter((a) => a.task_outcome === "completed").length;
      return { position: t.position, text: t.text, completed, attempts: tries.length, state: (!tries.length ? "not_run" : completed ? "done" : "not_done") as TaskState };
    });
    if (state === "partial" && !brokeAt) {
      const task = tasks.find((t) => t.state !== "done")!;
      const attempt = step.attempts.find((a) => a.question_position === task.position && a.task_outcome && a.task_outcome !== "completed" && a.task_outcome !== "cancelled");
      brokeAt = {
        step: step.position,
        step_name: step.name,
        task: task.position,
        task_text: task.text,
        tester: attempt?.persona_name ?? null,
        outcome: attempt?.task_outcome ?? null,
        note: finalNote(attempt?.response ?? null),
      };
    }
    return {
      position: step.position,
      name: step.name,
      login_label: step.login_label,
      run_id: step.run?.id ?? null,
      state,
      tasks,
      tasks_done: tasks.filter((t) => t.state === "done").length,
      issue_count: step.issues?.length ?? null,
    };
  });

  const settled = summaries.every((s) => s.state === "passed" || s.state === "partial" || s.state === "not_run");
  const outcome = brokeAt ? "broke" : settled && summaries.every((s) => s.state === "passed") ? "passed" : "in_progress";

  const top_issues = steps
    .flatMap((s) => (s.issues ?? []).map((issue) => ({ ...issue, step: s.position, step_name: s.name })))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.testers - a.testers || a.step - b.step)
    .slice(0, 5);

  const compared = steps.filter((s) => s.issues && s.previousIssues);
  const comparison = compared.length
    ? compared.reduce(
        (acc, s) => {
          const { changes, notSeen } = compareIssues(s.issues!, s.previousIssues!);
          acc.new += changes.filter((c) => c === "new").length;
          acc.recurring += changes.filter((c) => c === "recurring").length;
          acc.not_seen += notSeen.length;
          return acc;
        },
        { new: 0, recurring: 0, not_seen: 0 },
      )
    : null;

  return { steps: summaries, outcome, broke_at: brokeAt, top_issues, comparison };
}

/** Whether a finished step lets the flow continue: every task completed by at least one tester. */
export function stepPassed(tasks: { position: number }[], attempts: { question_position: number; task_outcome: string | null }[]) {
  return tasks.every((t) => attempts.some((a) => a.question_position === t.position && a.task_outcome === "completed"));
}
