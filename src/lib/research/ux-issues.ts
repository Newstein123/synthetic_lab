import { similarity } from "./text";

/*
 * Usability issues: problems found in recorded browser attempts, each tied to the
 * steps where it happened. The AI names and explains an issue; how many testers it
 * affected, where it happened and whether it blocked anyone come from the recording.
 */

export const UX_SEVERITIES = ["blocker", "major", "minor"] as const;
export type UxSeverity = (typeof UX_SEVERITIES)[number];

export const UX_CATEGORIES = ["broken", "navigation", "content", "forms", "feedback", "visibility", "performance", "trust", "other"] as const;
export type UxCategory = (typeof UX_CATEGORIES)[number];

export interface UxIssueEvidence {
  response_id: string;
  step_index: number;
}

/** Stored in research_reports.sections.ux_issues, most severe first. */
export interface UxIssue {
  title: string;
  severity: UxSeverity;
  category: UxCategory;
  task_positions: number[];
  /** Page paths where the cited steps happened. */
  pages: string[];
  what_happened: string;
  /** Verbatim from a tester's recorded thought or confusion note. */
  quote: { text: string; persona_snapshot_id: string } | null;
  suggested_fix: string;
  evidence: UxIssueEvidence[];
  /** Distinct testers in the evidence. */
  testers: number;
  /** Cited attempts that did not complete their task. */
  blocked_attempts: number;
}

export const UNFINISHED_OUTCOMES = ["failed", "gave_up", "step_limit"];

/** An attempt that did not finish and that no issue cites: why, if the analysis could tell. */
export interface UxUnfinishedAttempt {
  response_id: string;
  reason: string | null;
}

/** Path and query of a URL, or the input when it is not a URL. */
export function pagePath(url: string | null | undefined) {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

/** A blocker must have stopped at least one cited attempt; otherwise it is at most major. */
export function settleSeverity(proposed: UxSeverity, blockedAttempts: number): UxSeverity {
  return proposed === "blocker" && blockedAttempts === 0 ? "major" : proposed;
}

const RANK: Record<UxSeverity, number> = { blocker: 0, major: 1, minor: 2 };

export function sortIssues<T extends Pick<UxIssue, "severity" | "testers" | "task_positions">>(issues: T[]): T[] {
  return [...issues].sort(
    (a, b) => RANK[a.severity] - RANK[b.severity] || b.testers - a.testers || (a.task_positions[0] ?? 0) - (b.task_positions[0] ?? 0),
  );
}

export function severityCounts(issues: Pick<UxIssue, "severity">[]) {
  const counts: Record<UxSeverity, number> = { blocker: 0, major: 0, minor: 0 };
  for (const i of issues) counts[i.severity]++;
  return counts;
}

/** Pages an attempt went through, in order, without consecutive repeats. */
export function journey(steps: { step_index: number; url_before: string | null; url_after: string | null }[]): string[] {
  const pages: string[] = [];
  for (const s of [...steps].sort((a, b) => a.step_index - b.step_index)) {
    for (const p of [pagePath(s.url_before), pagePath(s.url_after)]) {
      if (p && pages.at(-1) !== p) pages.push(p);
    }
  }
  return pages;
}

/** Tasks every tester completed, with the median steps it took. */
export function smoothTasks(
  questions: { position: number }[],
  attempts: { question_position: number; task_outcome: string | null; steps_taken: number }[],
) {
  return questions.flatMap((q) => {
    const tries = attempts.filter((a) => a.question_position === q.position && a.task_outcome && a.task_outcome !== "cancelled" && a.task_outcome !== "blocked");
    if (!tries.length || tries.some((a) => a.task_outcome !== "completed")) return [];
    const steps = tries.map((a) => a.steps_taken).sort((a, b) => a - b);
    return [{ position: q.position, testers: tries.length, medianSteps: steps[Math.floor(steps.length / 2)] }];
  });
}

export type IssueChange = "new" | "recurring";

/**
 * Matches issues to the previous run of the same experiment: same category and
 * a shared page or similar title, or a very similar title. Returns the change for
 * each current issue and the previous issues that were not seen again.
 */
export function compareIssues(current: UxIssue[], previous: UxIssue[]) {
  const used = new Set<number>();
  const changes: IssueChange[] = current.map((c) => {
    let best = -1;
    let bestScore = 0;
    previous.forEach((p, i) => {
      if (used.has(i)) return;
      const titles = similarity(c.title, p.title);
      const samePlace = c.category === p.category && (c.pages.some((pg) => p.pages.includes(pg)) || titles >= 0.25);
      const score = samePlace ? titles + 0.5 : titles >= 0.5 ? titles : 0;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best < 0) return "new";
    used.add(best);
    return "recurring";
  });
  return { changes, notSeen: previous.filter((_, i) => !used.has(i)) };
}
