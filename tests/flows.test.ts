import { describe, expect, it } from "vitest";
import { finalNote, stepPassed, summarizeFlow, type FlowStepInput } from "@/lib/research/flow-summary";
import type { UxIssue } from "@/lib/research/ux-issues";

const issue = (title: string, severity: UxIssue["severity"], over: Partial<UxIssue> = {}): UxIssue => ({
  title,
  severity,
  category: "navigation",
  task_positions: [0],
  pages: ["/"],
  what_happened: `${title} happened`,
  quote: null,
  suggested_fix: "Fix it",
  evidence: [],
  testers: 1,
  blocked_attempts: 0,
  ...over,
});

const step = (position: number, over: Partial<FlowStepInput> = {}): FlowStepInput => ({
  position,
  name: `Step ${position + 1}`,
  login_label: position === 1 ? "Candidate" : "Recruiter",
  run: { id: `run-${position}`, status: "completed", run_number: 1 },
  tasks: [
    { position: 0, text: "First task" },
    { position: 1, text: "Second task" },
  ],
  attempts: [
    { question_position: 0, task_outcome: "completed", response: null, persona_name: "Aya" },
    { question_position: 1, task_outcome: "completed", response: null, persona_name: "Aya" },
  ],
  issues: [],
  previousIssues: null,
  ...over,
});

describe("flow summary", () => {
  it("reads the tester's own final note from a stored attempt, in English and Japanese", () => {
    expect(finalNote('Outcome: gave up after 5 steps.\nParticipant\'s final note: "It is not open yet."\nPages visited: /')).toBe("It is not open yet.");
    expect(finalNote("結果：断念\n参加者の最後のコメント：「まだ開いていません」")).toBe("まだ開いていません");
    expect(finalNote("Outcome: completed")).toBeNull();
    expect(finalNote(null)).toBeNull();
  });

  it("passes a step only when every task was completed by at least one tester", () => {
    const tasks = [{ position: 0 }, { position: 1 }];
    expect(stepPassed(tasks, [{ question_position: 0, task_outcome: "completed" }, { question_position: 1, task_outcome: "completed" }])).toBe(true);
    expect(
      stepPassed(tasks, [
        { question_position: 0, task_outcome: "completed" },
        { question_position: 1, task_outcome: "gave_up" },
        { question_position: 1, task_outcome: "completed" },
      ]),
    ).toBe(true);
    expect(stepPassed(tasks, [{ question_position: 0, task_outcome: "completed" }, { question_position: 1, task_outcome: "gave_up" }])).toBe(false);
  });

  it("reports where the flow broke with the task and the tester's words, and marks later steps not run", () => {
    const summary = summarizeFlow([
      step(0),
      step(1, {
        run: { id: "run-1", status: "completed", run_number: 1 },
        attempts: [
          {
            question_position: 0,
            task_outcome: "gave_up",
            response: 'Outcome: gave up after 4 steps.\nParticipant\'s final note: "The assessment is not open yet."',
            persona_name: "Ken",
          },
          { question_position: 1, task_outcome: "gave_up", response: null, persona_name: "Ken" },
        ],
        issues: [issue("Not open yet is listed as incomplete", "major")],
      }),
      step(2, {
        run: { id: "run-2", status: "cancelled", run_number: 1 },
        attempts: [{ question_position: 0, task_outcome: "cancelled", response: null, persona_name: "Aya" }],
        issues: null,
      }),
    ]);
    expect(summary.outcome).toBe("broke");
    expect(summary.broke_at).toEqual({
      step: 1,
      step_name: "Step 2",
      task: 0,
      task_text: "First task",
      tester: "Ken",
      outcome: "gave_up",
      note: "The assessment is not open yet.",
    });
    expect(summary.steps.map((s) => s.state)).toEqual(["passed", "partial", "not_run"]);
    expect(summary.steps[1].tasks.map((t) => t.state)).toEqual(["not_done", "not_done"]);
    expect(summary.steps[2].tasks.map((t) => t.state)).toEqual(["not_run", "not_run"]);
  });

  it("is in progress while steps are waiting or running, and passes when every step passed", () => {
    expect(summarizeFlow([step(0), step(1, { run: { id: "r", status: "waiting", run_number: 1 }, attempts: [] })]).outcome).toBe("in_progress");
    expect(summarizeFlow([step(0), step(1, { run: { id: "r", status: "running", run_number: 1 }, attempts: [] })]).steps[1].state).toBe("running");
    expect(summarizeFlow([step(0), step(1)]).outcome).toBe("passed");
  });

  it("ranks issues across steps by severity, then testers, and compares with the previous flow run", () => {
    const summary = summarizeFlow([
      step(0, {
        issues: [issue("Minor wording", "minor"), issue("Start time defaults to later", "major", { testers: 2 })],
        previousIssues: [issue("Start time defaults to later", "major"), issue("Old problem now gone", "minor", { category: "content", pages: ["/old"] })],
      }),
      step(1, { issues: [issue("Cannot start the assessment", "blocker", { category: "broken", pages: ["/a"] })], previousIssues: null }),
    ]);
    expect(summary.top_issues.map((i) => [i.title, i.step])).toEqual([
      ["Cannot start the assessment", 1],
      ["Start time defaults to later", 0],
      ["Minor wording", 0],
    ]);
    // Only step 1 has a previous report: one recurring, one new, one not seen again.
    expect(summary.comparison).toEqual({ new: 1, recurring: 1, not_seen: 1 });
  });
});
