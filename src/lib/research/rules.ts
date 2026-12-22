import type { ExperimentConfig, ResponseFlag } from "@/lib/db/types";
import type { ResearchLanguage } from "@/lib/domain";
import { findRepetitiveResponses } from "./diversity";
import { storedText } from "./stored-text";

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
  const t = storedText(config.project.research_language);
  const completed = responses.filter((r) => r.status === "completed" && r.response);

  for (const q of config.questions) {
    const answers = completed.filter((r) => r.question_position === q.position);
    const lacking = answers.filter((r) => r.missing_information);
    if (answers.length && lacking.length * 2 >= answers.length) {
      findings.push({
        type: "gap",
        title: t.gapTitle(q.position + 1),
        observation: t.gapObservation(lacking.length, answers.length, q.text, lacking[0].missing_information!),
        recommendation: t.gapRecommendation,
        importance: "medium",
        evidence_response_ids: lacking.map((r) => r.id),
      });
    }
    const failed = responses.filter((r) => r.question_position === q.position && r.status === "failed");
    if (failed.length) {
      findings.push({
        type: "gap",
        title: t.failedTitle(q.position + 1),
        observation: t.failedObservation(failed.length),
        recommendation: t.failedRecommendation,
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
      title: t.repetitiveTitle,
      observation: t.repetitiveObservation(repetitive.length),
      recommendation: t.repetitiveRecommendation,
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
      title: t.inconsistentTitle,
      observation: t.inconsistentObservation(inconsistent.length),
      recommendation: t.inconsistentRecommendation,
      importance: "low",
      evidence_response_ids: inconsistent.map((r) => r.id),
    });
  }

  return findings;
}

/** Marks responses that belong to a repetitive pair so the UI can show it per response. */
export function repetitionFlags(responses: RuleResponse[], language?: ResearchLanguage): Map<string, ResponseFlag> {
  const t = storedText(language);
  const completed = responses.filter((r) => r.status === "completed" && r.response);
  const out = new Map<string, ResponseFlag>();
  for (const g of findRepetitiveResponses(
    completed.map((r) => ({ id: r.id, questionKey: String(r.question_position), text: r.response! })),
  )) {
    for (const id of g.responseIds) {
      out.set(id, { code: "repetitive", message: t.repetitiveFlag(Math.round(g.score * 100)) });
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
  const t = storedText(config.project.research_language);
  const stepsOf = (id: string) => steps.filter((s) => s.response_id === id).sort((a, b) => a.step_index - b.step_index);

  for (const q of config.questions) {
    const tries = attempts.filter((a) => a.question_position === q.position && a.task_outcome && a.task_outcome !== "cancelled");
    const failed = tries.filter((a) => a.task_outcome !== "completed");
    if (failed.length) {
      findings.push({
        type: "gap",
        title: t.taskFailedTitle(q.position + 1, failed.length, tries.length),
        observation: t.taskFailedObservation(q.text, failed.map((f) => `${f.persona} (${t.outcome(f.task_outcome ?? "")})`).join(", ")),
        recommendation: t.taskFailedRecommendation,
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
  add(repeated, t.repeatedTitle, t.repeatedObservation(repeated.length), t.repeatedRecommendation, "medium");
  add(backtracked, t.backtrackTitle, t.backtrackObservation(backtracked.length), t.backtrackRecommendation, "medium");
  add(errored, t.erroredTitle, t.erroredObservation(errored.length), t.erroredRecommendation, "low");
  add(blocked, t.blockedTitle, t.blockedObservation(blocked.length), t.blockedRecommendation, "low");
  return findings;
}
