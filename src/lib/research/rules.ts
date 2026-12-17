import type { ExperimentConfig, ResponseFlag } from "@/lib/db/types";
import { findRepetitiveResponses } from "./diversity";

export interface RuleResponse {
  id: string;
  persona_snapshot_id: string;
  persona: string;
  question_position: number;
  status: string;
  response: string | null;
  missing_information: string | null;
  flags: ResponseFlag[];
}

export interface RuleFinding {
  type: "gap" | "data_quality";
  title: string;
  observation: string;
  recommendation: string;
  importance: "high" | "medium" | "low";
  evidence_response_ids: string[];
}

/**
 * Deterministic findings computed from recorded responses only. They describe
 * gaps and data-quality issues; they never interpret what customers want.
 */
export function ruleFindings(config: ExperimentConfig, responses: RuleResponse[]): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const completed = responses.filter((r) => r.status === "completed" && r.response);

  for (const q of config.questions) {
    const answers = completed.filter((r) => r.question_position === q.position);
    const lacking = answers.filter((r) => r.missing_information);
    if (answers.length && lacking.length * 2 >= answers.length) {
      findings.push({
        type: "gap",
        title: `Q${q.position + 1} could not be fully answered`,
        observation: `${lacking.length} of ${answers.length} participants said they lacked information to answer "${q.text}". For example: ${lacking[0].missing_information}`,
        recommendation: "Add the missing context (for example, a concept description, screenshots or price points) to the experiment and re-run it, or answer the question with real customers.",
        importance: "medium",
        evidence_response_ids: lacking.map((r) => r.id),
      });
    }
    const failed = responses.filter((r) => r.question_position === q.position && r.status === "failed");
    if (failed.length) {
      findings.push({
        type: "gap",
        title: `Q${q.position + 1} has failed simulations`,
        observation: `${failed.length} simulation${failed.length === 1 ? "" : "s"} for this question failed after retries, so these perspectives are missing.`,
        recommendation: "Re-run the experiment before relying on findings for this question.",
        importance: "low",
        evidence_response_ids: failed.map((r) => r.id),
      });
    }
  }

  const repetitive = findRepetitiveResponses(
    completed.map((r) => ({ id: r.id, questionKey: String(r.question_position), text: r.response! })),
  );
  if (repetitive.length) {
    const ids = [...new Set(repetitive.flatMap((g) => g.responseIds))];
    findings.push({
      type: "data_quality",
      title: "Some participants gave near-identical answers",
      observation: `${repetitive.length} pair${repetitive.length === 1 ? "" : "s"} of responses to the same question are highly similar, so these personas may not represent distinct perspectives.`,
      recommendation: "Review the personas involved and make their profiles more distinct before drawing conclusions.",
      importance: "medium",
      evidence_response_ids: ids,
    });
  }

  const inconsistent = completed.filter((r) =>
    r.flags.some((f) => f.code === "out_of_character" || f.code === "contradiction" || f.code === "invented_facts"),
  );
  if (inconsistent.length) {
    findings.push({
      type: "data_quality",
      title: "Some responses are inconsistent with their persona",
      observation: `${inconsistent.length} response${inconsistent.length === 1 ? " was" : "s were"} flagged as out of character, self-contradictory or containing invented facts.`,
      recommendation: "Treat findings that rely only on these responses with extra caution.",
      importance: "low",
      evidence_response_ids: inconsistent.map((r) => r.id),
    });
  }

  return findings;
}

/** Marks responses that belong to a repetitive pair so the UI can show it per response. */
export function repetitionFlags(responses: RuleResponse[]): Map<string, ResponseFlag> {
  const completed = responses.filter((r) => r.status === "completed" && r.response);
  const out = new Map<string, ResponseFlag>();
  for (const g of findRepetitiveResponses(
    completed.map((r) => ({ id: r.id, questionKey: String(r.question_position), text: r.response! })),
  )) {
    for (const id of g.responseIds) {
      out.set(id, { code: "repetitive", message: `Nearly identical to another participant's answer (${Math.round(g.score * 100)}% overlap)` });
    }
  }
  return out;
}

// ── Usability (browser) signals ────────────────────────────────────────

export interface StepSignal {
  response_id: string;
  step_index: number;
  action_type: string;
  target_description: string | null;
  url_before: string | null;
  url_after: string | null;
  outcome: string;
}

export interface AttemptSignal {
  id: string;
  persona: string;
  question_position: number;
  task_outcome: string | null;
}

const path = (u: string | null) => {
  if (!u) return "";
  try {
    const url = new URL(u);
    return url.pathname + url.search;
  } catch {
    return u;
  }
};

/**
 * Deterministic usability findings from recorded browser steps: task failures,
 * repeated actions, back-and-forth navigation, interaction errors and blocked
 * or denied actions. Evidence points at the task attempts (responses).
 */
export function usabilityFindings(config: ExperimentConfig, attempts: AttemptSignal[], steps: StepSignal[]): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const stepsOf = (id: string) => steps.filter((s) => s.response_id === id).sort((a, b) => a.step_index - b.step_index);

  for (const q of config.questions) {
    const tries = attempts.filter((a) => a.question_position === q.position && a.task_outcome && a.task_outcome !== "cancelled");
    const failed = tries.filter((a) => a.task_outcome !== "completed");
    if (failed.length) {
      findings.push({
        type: "gap",
        title: `Q${q.position + 1} task not completed by ${failed.length} of ${tries.length} participants`,
        observation: `"${q.text}" was not completed by ${failed.map((f) => `${f.persona} (${f.task_outcome?.replace("_", " ")})`).join(", ")}.`,
        recommendation: "Review the recorded steps and screenshots for these attempts to see where participants got stuck, then test the flow with real users.",
        importance: failed.length * 2 >= tries.length ? "high" : "medium",
        evidence_response_ids: failed.map((f) => f.id),
      });
    }
  }

  const repeated: string[] = [];
  const backtracked: string[] = [];
  const errored: string[] = [];
  const blocked: string[] = [];
  for (const a of attempts) {
    const list = stepsOf(a.id);
    const counts = new Map<string, number>();
    for (const s of list) {
      if (s.action_type === "click" && s.target_description) {
        const key = `${s.target_description}@${path(s.url_before)}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    if ([...counts.values()].some((n) => n >= 3)) repeated.push(a.id);
    const pages = list.map((s) => path(s.url_after)).filter(Boolean);
    const visits = pages.filter((p, i) => i === 0 || p !== pages[i - 1]);
    if (visits.some((p, i) => i >= 2 && p === visits[i - 2] && p !== visits[i - 1])) backtracked.push(a.id);
    if (list.filter((s) => s.outcome === "error" || s.outcome === "rejected").length >= 2) errored.push(a.id);
    if (list.some((s) => s.outcome === "blocked" || s.outcome === "denied")) blocked.push(a.id);
  }
  const add = (ids: string[], title: string, observation: string, recommendation: string, importance: RuleFinding["importance"]) => {
    if (ids.length) findings.push({ type: "data_quality", title, observation, recommendation, importance, evidence_response_ids: ids });
  };
  add(repeated, "Participants repeated the same click", `In ${repeated.length} task attempt(s) a participant clicked the same element 3+ times on the same page, which suggests the element did not respond as expected.`, "Check whether these controls give clear feedback when used.", "medium");
  add(backtracked, "Participants navigated back and forth", `In ${backtracked.length} task attempt(s) a participant returned to a page they had just left, a common sign of unclear navigation.`, "Review the navigation labels on these pages.", "medium");
  add(errored, "Interactions failed repeatedly", `In ${errored.length} task attempt(s) two or more actions failed or were rejected.`, "Look at the recorded errors for broken or hard-to-reach controls.", "low");
  add(blocked, "Some actions were blocked or denied", `In ${blocked.length} task attempt(s) the safety policy blocked a navigation or a reviewer denied a risky action, so the task may not reflect the full flow.`, "Interpret these attempts with care.", "low");
  return findings;
}
