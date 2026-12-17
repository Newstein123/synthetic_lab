import type { FindingRow, Severity } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";

/**
 * Deterministic usability signals computed only from recorded evidence
 * (actions, outcomes, URLs, screenshots). No AI involved.
 */
export interface RuleFinding {
  ref: string;
  title: string;
  severity: Severity;
  category: FindingRow["category"];
  description: string;
  observed: string;
  action_ids: string[];
  screenshot_ids: string[];
  synthetic_user_ids: string[];
  task_ids: string[];
  recommendation: { title: string; description: string };
}

const signature = (a: RunDetail["actions"][number]) =>
  `${a.action_type}|${a.target_description ?? ""}|${a.value ?? ""}|${a.url_before ?? ""}`;

function pathOf(url: string | null) {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.pathname + u.hash;
  } catch {
    return url;
  }
}

export function computeSignals(data: RunDetail): RuleFinding[] {
  const out: RuleFinding[] = [];
  const name = (userId: string) => data.syntheticUsers.find((u) => u.id === userId)?.name ?? "A synthetic user";
  const sessionActions = (sessionId: string, taskId: string) =>
    data.actions.filter((a) => a.session_id === sessionId && a.task_id === taskId);
  const shotsOf = (actions: RunDetail["actions"], n = 3) =>
    [...new Set(actions.map((a) => a.screenshot_id).filter((x): x is string => Boolean(x)))].slice(-n);
  const nSessions = data.sessions.length;

  for (const task of data.tasks) {
    // 1. Task failures.
    const failed = data.sessions.filter((s) => s.task_results.find((r) => r.task_id === task.id)?.status === "failed");
    if (failed.length) {
      const share = failed.length / Math.max(1, nSessions);
      const actions = failed.flatMap((s) => sessionActions(s.id, task.id).slice(-5));
      out.push({
        ref: "",
        title: `${failed.length} of ${nSessions} synthetic users failed “${task.title}”`,
        severity: share === 1 ? "critical" : share > 0.5 ? "high" : "medium",
        category: "task_failure",
        description: `The completion condition (“${task.success_criteria}”) was not reached.`,
        observed: failed
          .map((s) => `${name(s.synthetic_user_id)}: ${s.task_results.find((r) => r.task_id === task.id)?.reason || "failed"}`)
          .join(" · "),
        action_ids: actions.map((a) => a.id),
        screenshot_ids: shotsOf(actions),
        synthetic_user_ids: failed.map((s) => s.synthetic_user_id),
        task_ids: [task.id],
        recommendation: {
          title: "Review the failing step in the journey",
          description: "Inspect the final screenshots of each failed attempt and remove the blocker on the critical path.",
        },
      });
    }

    for (const session of data.sessions) {
      const actions = sessionActions(session.id, task.id);
      const result = session.task_results.find((r) => r.task_id === task.id);

      // 2. Repeated identical actions.
      const counts = new Map<string, RunDetail["actions"]>();
      for (const a of actions) {
        if (a.action_type === "finish" || a.action_type === "screenshot") continue;
        const key = signature(a);
        counts.set(key, [...(counts.get(key) ?? []), a]);
      }
      for (const repeated of counts.values()) {
        if (repeated.length < 3) continue;
        const a = repeated[0];
        out.push({
          ref: "",
          title: `Repeated action: ${a.action_type} ${a.target_description ?? a.value ?? ""}`.trim(),
          severity: result?.status === "completed" ? "low" : "medium",
          category: "repeated_actions",
          description: `${name(session.synthetic_user_id)} performed the same action ${repeated.length} times on ${pathOf(a.url_before)} during “${task.title}”.`,
          observed: `${repeated.length}× identical ${a.action_type} on ${pathOf(a.url_before)}; outcomes: ${repeated.map((r) => r.outcome).join(", ")}.`,
          action_ids: repeated.map((r) => r.id),
          screenshot_ids: shotsOf(repeated),
          synthetic_user_ids: [session.synthetic_user_id],
          task_ids: [task.id],
          recommendation: {
            title: "Make the result of this action obvious",
            description: "Repeated identical attempts usually mean the interface gave no clear feedback. Show inline confirmation or a specific error.",
          },
        });
      }

      // 3. Back-and-forth navigation (A → B → A).
      const urls = actions.map((a) => pathOf(a.url_after ?? a.url_before)).filter(Boolean);
      const visited: string[] = [];
      for (const u of urls) if (visited.at(-1) !== u) visited.push(u);
      let backtracks = 0;
      for (let i = 2; i < visited.length; i++) if (visited[i] === visited[i - 2]) backtracks++;
      if (backtracks >= 2) {
        out.push({
          ref: "",
          title: `Back-and-forth navigation while “${task.title}”`,
          severity: "low",
          category: "navigation",
          description: `${name(session.synthetic_user_id)} returned to a previous page ${backtracks} times.`,
          observed: `Page sequence: ${visited.join(" → ")}`,
          action_ids: actions.map((a) => a.id),
          screenshot_ids: shotsOf(actions),
          synthetic_user_ids: [session.synthetic_user_id],
          task_ids: [task.id],
          recommendation: {
            title: "Clarify navigation labels",
            description: "Backtracking suggests users could not predict where a link leads. Use the users' vocabulary for navigation items.",
          },
        });
      }

      // 4. Interaction errors / blocked or rejected actions.
      const problems = actions.filter((a) => a.outcome === "error" || a.outcome === "blocked");
      if (problems.length >= 2) {
        out.push({
          ref: "",
          title: `Interaction errors during “${task.title}”`,
          severity: "low",
          category: "error_handling",
          description: `${problems.length} actions by ${name(session.synthetic_user_id)} could not be completed by the browser.`,
          observed: problems.map((p) => `${p.action_type} ${p.target_description ?? ""}: ${p.error}`).join(" · "),
          action_ids: problems.map((p) => p.id),
          screenshot_ids: shotsOf(problems),
          synthetic_user_ids: [session.synthetic_user_id],
          task_ids: [task.id],
          recommendation: {
            title: "Check element availability",
            description: "Elements that time out or are covered by overlays also block real users. Verify they are visible and enabled when needed.",
          },
        });
      }
    }

    // 5. Long paths for completed tasks relative to the fastest user.
    const completedSteps = data.sessions
      .map((s) => ({ s, r: s.task_results.find((r) => r.task_id === task.id) }))
      .filter((x) => x.r?.status === "completed");
    if (completedSteps.length >= 2) {
      const fastest = Math.min(...completedSteps.map((x) => x.r!.steps));
      for (const { s, r } of completedSteps) {
        if (r!.steps >= Math.max(fastest * 2, fastest + 4)) {
          const actions = sessionActions(s.id, task.id);
          out.push({
            ref: "",
            title: `${name(s.synthetic_user_id)} needed ${r!.steps} steps for “${task.title}” (fastest: ${fastest})`,
            severity: "low",
            category: "navigation",
            description: "The task was completed, but with a much longer path than another synthetic user.",
            observed: `${r!.steps} steps vs. ${fastest} for the fastest user.`,
            action_ids: actions.map((a) => a.id),
            screenshot_ids: shotsOf(actions),
            synthetic_user_ids: [s.synthetic_user_id],
            task_ids: [task.id],
            recommendation: {
              title: "Shorten the path for this audience",
              description: "Compare both journeys and surface the shortcut the faster user found.",
            },
          });
        }
      }
    }
  }
  return out.map((f, i) => ({ ...f, ref: `R${i + 1}` }));
}
