import { describe, expect, it } from "vitest";
import { keepGroundedIssues, parseStepRef, uxIssuesProblem, type UxIssuesOutput } from "@/lib/ai/ux-issue-analyzer";
import type { UxIssueInput } from "@/lib/ai/prompts/ux-issues.v1";
import type { ExperimentConfig } from "@/lib/db/types";
import { compareIssues, journey, pagePath, settleSeverity, smoothTasks, sortIssues, type UxIssue } from "@/lib/research/ux-issues";

const input = {
  config: { questions: [], project: { name: "Acme" } } as unknown as ExperimentConfig,
  personas: [
    { name: "Aria", summary: "" },
    { name: "Ben", summary: "" },
    { name: "Chen", summary: "" },
  ],
  attempts: [
    {
      ref: "A1",
      persona: "Aria",
      task_position: 0,
      outcome: "gave_up",
      steps: [
        { n: 1, action: "click Features", page: "/", outcome: "success", thought: "Pricing is usually in the menu", confusion: null, error: null },
        { n: 2, action: "click Features", page: "/features", outcome: "success", thought: null, confusion: "I still cannot find the price", error: null },
      ],
    },
    {
      ref: "A2",
      persona: "Ben",
      task_position: 0,
      outcome: "completed",
      steps: [{ n: 1, action: "scroll down", page: "/", outcome: "success", thought: "Maybe the footer has it", confusion: null, error: null }],
    },
  ],
  screenshots: [],
} satisfies UxIssueInput;

const issue = (over: Partial<UxIssuesOutput["issues"][number]> = {}): UxIssuesOutput["issues"][number] => ({
  title: "Pricing is not linked from the main menu",
  severity: "blocker",
  category: "navigation",
  what_happened: "Aria opened Features twice looking for prices and gave up; Ben found pricing only in the footer.",
  suggested_fix: "Add Pricing to the main menu.",
  evidence: ["A1#2", "A2#1"],
  quotes: [{ step: "A1#2", text: "cannot find the price" }],
  ...over,
});

describe("usability issue grounding", () => {
  it("accepts an issue whose steps, quote and names are all in the recording", () => {
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue()] }, input)).toBeNull();
  });

  it("requires every unfinished attempt to be cited or explained", () => {
    const onlyBen = issue({ evidence: ["A2#1"], quotes: [], what_happened: "Ben found pricing only in the footer." });
    expect(uxIssuesProblem({ other_explanations: [], issues: [onlyBen] }, input)).toMatch(/attempts A1 did not finish/);
    expect(uxIssuesProblem({ other_explanations: [{ attempt: "A1", reason: "The tester misread the task." }], issues: [onlyBen] }, input)).toBeNull();
  });

  it("parses step refs", () => {
    expect(parseStepRef("A3#5")).toEqual({ attempt: "A3", n: 5 });
    expect(parseStepRef(" A12 # 1 ")).toEqual({ attempt: "A12", n: 1 });
    expect(parseStepRef("R3")).toBeNull();
  });

  it("rejects unknown steps, invented quotes, uncited names and wrong counts", () => {
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ evidence: ["A1#9"] })] }, input)).toMatch(/unknown steps A1#9/);
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ quotes: [{ step: "A1#2", text: "the site is terrible" }] })] }, input)).toMatch(/does not appear verbatim/);
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ quotes: [{ step: "A1#1", text: "Pricing is usually" }], evidence: ["A2#1"] })] }, input)).toMatch(/not in its evidence/);
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ evidence: ["A1#2"], quotes: [] })] }, input)).toMatch(/names Ben/);
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ what_happened: "3 of 3 testers could not find pricing." })] }, input)).toMatch(/only 2 participant/);
    expect(uxIssuesProblem({ other_explanations: [], issues: [issue({ what_happened: "67% of testers could not find pricing." })] }, input)).toMatch(/percentages/);
  });

  it("keeps only grounded issues as a last resort, dropping quotes that are not verbatim", () => {
    const kept = keepGroundedIssues(
      { other_explanations: [], issues: [issue({ quotes: [{ step: "A1#2", text: "made up words" }, { step: "A1#2", text: "cannot find the price" }] }), issue({ title: "Invented", evidence: ["A9#1"] })] },
      input,
    );
    expect(kept.issues.map((i) => i.title)).toEqual(["Pricing is not linked from the main menu"]);
    expect(kept.issues[0].quotes).toEqual([{ step: "A1#2", text: "cannot find the price" }]);
  });
});

const stored = (over: Partial<UxIssue>): UxIssue => ({
  title: "Pricing is not linked from the main menu",
  severity: "major",
  category: "navigation",
  task_positions: [0],
  pages: ["/features"],
  what_happened: "",
  quote: null,
  suggested_fix: "",
  evidence: [],
  testers: 1,
  blocked_attempts: 0,
  ...over,
});

describe("usability issue helpers", () => {
  it("only calls an issue a blocker when a cited attempt did not finish", () => {
    expect(settleSeverity("blocker", 0)).toBe("major");
    expect(settleSeverity("blocker", 1)).toBe("blocker");
    expect(settleSeverity("minor", 2)).toBe("minor");
  });

  it("sorts by severity, then by testers affected", () => {
    const sorted = sortIssues([stored({ title: "a", severity: "minor", testers: 5 }), stored({ title: "b", testers: 1 }), stored({ title: "c", testers: 3 }), stored({ title: "d", severity: "blocker" })]);
    expect(sorted.map((i) => i.title)).toEqual(["d", "c", "b", "a"]);
  });

  it("builds the page path of an attempt without repeats", () => {
    expect(pagePath("https://acme.test/pricing?plan=pro#top")).toBe("/pricing?plan=pro");
    expect(
      journey([
        { step_index: 1, url_before: "https://acme.test/features", url_after: "https://acme.test/features" },
        { step_index: 0, url_before: "https://acme.test/", url_after: "https://acme.test/features" },
        { step_index: 2, url_before: "https://acme.test/features", url_after: "https://acme.test/" },
      ]),
    ).toEqual(["/", "/features", "/"]);
  });

  it("lists tasks every tester completed", () => {
    const attempts = [
      { question_position: 0, task_outcome: "completed", steps_taken: 4 },
      { question_position: 0, task_outcome: "completed", steps_taken: 6 },
      { question_position: 1, task_outcome: "completed", steps_taken: 3 },
      { question_position: 1, task_outcome: "gave_up", steps_taken: 9 },
    ];
    expect(smoothTasks([{ position: 0 }, { position: 1 }], attempts)).toEqual([{ position: 0, testers: 2, medianSteps: 6 }]);
  });

  it("matches issues to the previous run", () => {
    const previous = [stored({}), stored({ title: "Sign-up form rejects valid phone numbers", category: "forms", pages: ["/signup"] })];
    const current = [stored({ title: "Main menu has no link to pricing" }), stored({ title: "Checkout button gives no feedback", category: "feedback", pages: ["/cart"] })];
    const { changes, notSeen } = compareIssues(current, previous);
    expect(changes).toEqual(["recurring", "new"]);
    expect(notSeen.map((i) => i.category)).toEqual(["forms"]);
  });
});
