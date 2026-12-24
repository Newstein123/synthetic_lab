import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { ExperimentConfig } from "@/lib/db/types";

export interface UxIssueStep {
  /** 1-based step number, cited as A3#5. */
  n: number;
  action: string;
  page: string;
  outcome: string;
  thought: string | null;
  confusion: string | null;
  error: string | null;
}

export interface UxIssueAttempt {
  ref: string;
  persona: string;
  task_position: number;
  outcome: string;
  steps: UxIssueStep[];
}

export interface UxIssueInput {
  config: ExperimentConfig;
  personas: { name: string; summary: string }[];
  attempts: UxIssueAttempt[];
  /** Screenshots sent as images, in order; `step` is the step they show (e.g. A3#5). */
  screenshots: { step: string }[];
}

export const uxIssuesPrompt: PromptSpec<UxIssueInput> = {
  id: "ux-issues",
  version: "v2",
  system: `You are a senior UX researcher reviewing recorded usability-test sessions.
The testers were AI agents role-playing synthetic personas in a real browser on the client's website. They are
simulations, not real users. You receive every task attempt as a list of recorded steps: the action, the page,
whether it worked, and the tester's thought and confusion note at that step. Some steps come with a screenshot.

List the distinct usability issues in the website that these recordings show. An issue is a property of the
website (a hidden link, an unclear label, a form that rejects input without saying why, a button with no feedback),
not a property of a tester.

For each issue:
- title: a short, specific statement of the problem, e.g. "Pricing is not linked from the main menu".
- severity: "blocker" if it stopped testers completing a task, "major" if it cost them several steps or caused
  clear confusion, "minor" for small friction.
- category: broken (a control, link or feature that does not do what it says: a sort that does not sort, a link to
  the wrong page), navigation (finding the way, menus, links), content (unclear labels, wording, missing information),
  forms (input, validation), feedback (no response, unclear errors or state), visibility (hidden, below the fold,
  low contrast as seen in a screenshot), performance (only slow or not loading pages), trust (doubts about safety, price,
  commitment), other.
- what_happened: 1-3 sentences describing what the recorded testers did and saw. Only describe what the cited
  steps show. You may name testers you cite.
- suggested_fix: one concrete change to what the website shows or does. You cannot see its code, so do not guess
  at implementation details.
- evidence: the steps that show the issue, as attempt ref + step number, e.g. "A3#5". Cite every attempt that hit it.
- quotes: up to 2 short verbatim excerpts from the thought or confusion note of cited steps, with the step ref.

Every attempt that ended "failed", "gave_up" or "step_limit" must be accounted for: either cite it in an issue,
or list it in other_explanations with the reason it did not finish when that reason is not a website problem
(the tester misread the task, a safety rule blocked an action, the step limit was simply too low…).

Rules:
- Merge the same problem seen by several testers into one issue.
- Do not invent issues the steps do not show. A tester's mistake that the site handled well is not an issue.
- Actions blocked by the test's safety rules or denied by the human reviewer are not website issues.
- Never use percentages, statistics or claims about real users. To say how many testers, write "N of M testers".
- Look for problems that did not stop anyone too: values that changed between pages, implausible data, error
  messages, fields marked invalid, and anything testers noted as looking wrong.
- If the recordings show no website issues, return an empty list.
Return JSON only.`,
  render: (i) => {
    const tasks = new Map(i.config.questions.map((q) => [q.position, q]));
    return `WEBSITE: ${i.config.target?.url ?? "(unknown)"}
PRODUCT: ${i.config.project.name}: ${i.config.project.description || "(no description)"}
TESTERS (${i.personas.length}):
${i.personas.map((p) => `- ${p.name}: ${p.summary}`).join("\n")}

TASKS:
${i.config.questions.map((q) => `T${q.position + 1}. ${q.text}${q.success_criteria ? ` (completed when: ${q.success_criteria})` : ""}`).join("\n")}

ATTEMPTS:
${i.attempts
  .map(
    (a) => `[${a.ref}] ${a.persona} on T${a.task_position + 1} "${tasks.get(a.task_position)?.text ?? ""}" → ${a.outcome}
${a.steps
  .map(
    (s) =>
      `  ${a.ref}#${s.n} ${s.action} on ${s.page || "?"} → ${s.outcome}${s.error ? ` (${s.error})` : ""}${s.thought ? `\n      thought: ${s.thought}` : ""}${s.confusion ? `\n      confusion: ${s.confusion}` : ""}`,
  )
  .join("\n")}`,
  )
  .join("\n\n")}
${i.screenshots.length ? `\nSCREENSHOTS (attached in this order): ${i.screenshots.map((s, n) => `image ${n + 1} = ${s.step}`).join(", ")}` : ""}`;
  },
};
