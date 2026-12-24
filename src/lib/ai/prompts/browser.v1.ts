import type { PromptSpec } from "@/lib/ai/gemini-client";
import type { Observation } from "@/lib/browser/observe";
import { formatObservation } from "@/lib/browser/observe";
import type { PersonaProfile, ResearchLanguage } from "@/lib/domain";

export interface BrowserTask {
  text: string;
  success_criteria: string;
}

export interface PlannerInput {
  persona: PersonaProfile;
  objective: string;
  task: BrowserTask;
  identity: { name: string; email: string; password: string };
  step: number;
  maxSteps: number;
  history: string[];
  observation: Observation;
  /** Language for human-readable output; default English. */
  language?: ResearchLanguage;
}

export interface VerifierInput {
  task: BrowserTask;
  claim: string;
  observation: Observation;
  /** What the tester noted on earlier pages of this attempt, oldest first. */
  notes: string[];
}

function personaBlock(p: PersonaProfile) {
  return `You are role-playing this synthetic user (an AI-generated profile, not a real person):
${p.name}, ${p.occupation}${p.age_range ? `, ${p.age_range}` : ""}
Background: ${p.background}
Experience: ${p.experience_level}; technical knowledge: ${p.technical_knowledge}; budget sensitivity: ${p.budget_sensitivity}
Goals: ${p.goals.join("; ")}
Pain points: ${p.pain_points.join("; ")}
Preferences: ${p.preferences.join("; ")}
Behavioral characteristics (follow these closely): ${p.behavioral_traits.join("; ")}`;
}

export const browserPlannerPrompt: PromptSpec<PlannerInput> = {
  id: "browser-planner",
  version: "v2",
  system: `You control a real web browser on behalf of a synthetic user in a usability test.
Each turn you receive the persona, the current task, the recent action history, a list of interactive elements
(each with a handle like [e12]) and a screenshot. Choose exactly ONE next action.

Allowed actions:
- click (element_id)                - fill (element_id, value = text)
- select (element_id, value = option text)
- navigate (value = URL on the same site; prefer clicking links like a real user would)
- scroll (value = "up" | "down")    - wait (value = milliseconds, max 5000)
- finish (task_status = "completed" or "failed")

Rules:
- Behave like the persona, not like an expert tester. Their experience, technical knowledge and behavioral
  characteristics decide how they explore and when they give up.
- Only reference element handles that appear in the CURRENT element list. Never invent selectors or run scripts.
- Use only the provided synthetic test identity for personal data. Never enter payment card details.
- Avoid destructive or financial actions (delete, pay, cancel subscription) unless the task explicitly requires it.
- Choose finish with task_status "completed" only when the task's completion condition is visibly met.
- Choose finish with task_status "failed" if the persona would realistically give up.
- observation_summary is your notebook: write down the exact values that matter for the task (prices, names,
  counts, messages) as you see them. When a task asks you to check or compare something, record each value on
  the page where you see it, and only say they match if you recorded both. Never claim a check you did not do.
- A field marked "MARKED INVALID by the site" means the site rejected what you entered: say so in confusion and
  try a different value if the persona would.
- If something looks wrong even though you can continue (an implausible value, a broken image, a price that
  changed between pages, overlapping or misaligned elements, an error message), describe it in confusion.
- If an action did not have the expected effect, do not repeat it blindly; reconsider.
- Report confusion honestly in the persona's voice when labels, errors or layout are unclear.`,
  render: (i) => `${personaBlock(i.persona)}

Experiment objective: ${i.objective || "(none)"}

CURRENT TASK: ${i.task.text}
Completion condition: ${i.task.success_criteria}

Synthetic test identity (use only these values when personal data is needed):
- Full name: ${i.identity.name}
- Email: ${i.identity.email}
- Password: ${i.identity.password}

Step ${i.step} of at most ${i.maxSteps} for this task.

Recent history (oldest first):
${i.history.length ? i.history.join("\n") : "(no actions yet in this task)"}

CURRENT PAGE:
${formatObservation(i.observation)}

The screenshot of the current viewport is attached. Return your next action as JSON.`,
};

export const browserVerifierPrompt: PromptSpec<VerifierInput> = {
  id: "browser-verifier",
  version: "v2",
  system: `You verify whether a usability-test task was completed, using ONLY the evidence provided
(page text, element list, screenshot, and the tester's notes from earlier pages of this attempt).
Do not assume anything that is not visible or noted.
Quote the exact visible text or URL that proves or disproves completion in "evidence".
Then check the tester's claim itself: list in "unsupported_claims" every statement in it that neither the
current page nor the earlier notes show, especially claims that two values match, that something was checked or
compared, or that something looked correct. Return an empty list when everything claimed is shown.`,
  render: (i) => `Task: ${i.task.text}
Completion condition: ${i.task.success_criteria}
The synthetic user claims: "${i.claim}"

TESTER'S NOTES FROM EARLIER PAGES (oldest first):
${i.notes.length ? i.notes.join("\n") : "(none)"}

CURRENT PAGE:
${formatObservation(i.observation)}

Is the completion condition met on this page? Return JSON.`,
};
