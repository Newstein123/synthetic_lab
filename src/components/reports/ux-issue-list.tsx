"use client";

import { useState } from "react";
import { AlertOctagon, AlertTriangle, Info, Play } from "lucide-react";
import type { StepView } from "@/components/runs/usability";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import type { ResponseRow } from "@/lib/db/types";
import type { IssueChange, UxIssue, UxSeverity, UxUnfinishedAttempt } from "@/lib/research/ux-issues";
import { TaskOutcomeBadge } from "@/components/runs/task-outcome-badge";
import { cn } from "@/lib/utils";
import { AttemptViewer, screenshotSteps, type OpenAttempt } from "./attempt-screens";

const SEVERITY_STYLES: Record<UxSeverity, { cls: string; Icon: typeof Info }> = {
  blocker: { cls: "bg-rose-50 text-rose-800 ring-rose-200", Icon: AlertOctagon },
  major: { cls: "bg-amber-50 text-amber-900 ring-amber-200", Icon: AlertTriangle },
  minor: { cls: "bg-slate-100 text-slate-700 ring-slate-200", Icon: Info },
};

export function SeverityBadge({ severity }: { severity: UxSeverity }) {
  const t = useMessages().reports.ux;
  const { cls, Icon } = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.minor;
  return (
    <span title={t.severityHint[severity]} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1", cls)}>
      <Icon className="size-3" aria-hidden />
      {t.severity[severity]}
    </span>
  );
}

/** Usability issues, most severe first, each with the recorded screen and steps it is based on. */
export function UxIssueList({
  issues,
  changes,
  previousRun,
  participants,
  responses,
  steps,
  actions,
  unfinished = [],
}: {
  issues: UxIssue[];
  /** Attempts that did not finish and that no issue cites. */
  unfinished?: UxUnfinishedAttempt[];
  changes?: IssueChange[];
  previousRun?: number;
  participants: { snapshot_id: string; name: string }[];
  responses: ResponseRow[];
  steps: StepView[];
  /** One Decision Center button per issue, rendered on the server. */
  actions: React.ReactNode[];
}) {
  const t = useMessages().reports.ux;
  const [open, setOpen] = useState<OpenAttempt | null>(null);
  const names = new Map(participants.map((p) => [p.snapshot_id, p.name]));
  const responseById = new Map(responses.map((r) => [r.id, r]));

  /** Cited steps grouped by attempt, in recording order. */
  const attemptsOf = (issue: UxIssue) => {
    const byAttempt = new Map<string, number[]>();
    for (const e of issue.evidence) byAttempt.set(e.response_id, [...(byAttempt.get(e.response_id) ?? []), e.step_index]);
    return [...byAttempt].map(([responseId, list]) => ({ responseId, steps: [...new Set(list)].sort((a, b) => a - b) }));
  };

  /** Viewer position of a step: its own screenshot, or the last one recorded before it. */
  const openAt = (responseId: string, stepIndex: number): OpenAttempt | null => {
    const shots = screenshotSteps(steps, responseId);
    if (!shots.length) return null;
    const before = shots.filter((s) => s.step_index <= stepIndex).length - 1;
    return { responseId, index: Math.max(before, 0) };
  };

  return (
    <div className="space-y-4">
      {issues.length === 0 && <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">{t.noIssues}</p>}
      {issues.map((issue, i) => {
        const first = issue.evidence[0];
        const shot = steps.find((s) => s.response_id === first?.response_id && s.step_index === first.step_index && s.screenshot_url);
        const firstResponse = first ? responseById.get(first.response_id) : undefined;
        const change = changes?.[i];
        return (
          <article key={i} id={`issue-${i + 1}`} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card print:break-inside-avoid">
            <div className="space-y-1.5 border-b p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">#{i + 1}</span>
                <SeverityBadge severity={issue.severity} />
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t.category[issue.category] ?? issue.category}</span>
                {change && previousRun !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      change === "new" ? "bg-indigo-50 text-indigo-800" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {change === "new" ? t.change.new : fmt(t.change.recurring, { n: previousRun })}
                  </span>
                )}
              </div>
              <h3 className="text-base font-semibold">{issue.title}</h3>
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{fmt(t.testers, { count: issue.testers, total: participants.length })}</span>
                <span>{plural(t.tasks, issue.task_positions.length, { list: issue.task_positions.map((p) => p + 1).join(", ") })}</span>
                {issue.pages.map((p) => (
                  <span key={p} className="max-w-full truncate font-mono">
                    {p}
                  </span>
                ))}
              </p>
            </div>
            <div className="grid gap-4 p-4 md:grid-cols-5">
              <figure className="md:col-span-2">
                {shot?.screenshot_url && firstResponse ? (
                  <button
                    type="button"
                    className="block w-full overflow-hidden rounded-lg border bg-muted"
                    onClick={() => setOpen(openAt(first.response_id, first.step_index))}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                    <img
                      src={shot.screenshot_url}
                      alt={fmt(t.screenshotAlt, {
                        name: names.get(firstResponse.persona_snapshot_id) ?? "",
                        task: firstResponse.question_position + 1,
                        step: first.step_index + 1,
                      })}
                      className="aspect-[16/10] w-full object-cover object-top"
                    />
                  </button>
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center rounded-lg bg-muted p-3 text-center text-xs text-muted-foreground">
                    {t.noScreenshot}
                  </div>
                )}
              </figure>
              <div className="space-y-3 text-sm md:col-span-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t.whatHappened}</p>
                  <p className="mt-0.5">{issue.what_happened}</p>
                </div>
                {issue.quote && (
                  <blockquote className="border-l-2 border-amber-300 pl-3 text-amber-900">
                    &ldquo;{issue.quote.text}&rdquo;
                    <span className="block text-xs text-muted-foreground">{names.get(issue.quote.persona_snapshot_id)}</span>
                  </blockquote>
                )}
                <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                  <p className="text-xs font-medium text-emerald-800">{t.suggestedFix}</p>
                  <p className="mt-0.5">{issue.suggested_fix}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t.evidence}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {attemptsOf(issue).map(({ responseId, steps: cited }) => {
                      const r = responseById.get(responseId);
                      if (!r) return null;
                      const target = openAt(responseId, cited[0]);
                      return (
                        <button
                          key={responseId}
                          type="button"
                          disabled={!target}
                          onClick={() => setOpen(target)}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs hover:border-primary hover:text-primary disabled:opacity-60 print:border-0 print:px-0"
                        >
                          <Play className="size-3 print:hidden" aria-hidden />
                          {fmt(t.evidenceAttempt, { name: names.get(r.persona_snapshot_id) ?? "", task: r.question_position + 1 })}
                          <span className="text-muted-foreground">{plural(t.evidenceSteps, cited.length, { list: cited.map((n) => n + 1).join(", ") })}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="print:hidden">{actions[i]}</div>
              </div>
            </div>
          </article>
        );
      })}
      {unfinished.length > 0 && (
        <section className="space-y-2 rounded-xl border bg-card p-4 print:break-inside-avoid">
          <h3 className="text-sm font-semibold">{t.unfinishedTitle}</h3>
          <p className="text-xs text-muted-foreground">{t.unfinishedHint}</p>
          <ul className="divide-y text-sm">
            {unfinished.map((u) => {
              const r = responseById.get(u.response_id);
              if (!r) return null;
              const target = openAt(r.id, Number.MAX_SAFE_INTEGER);
              return (
                <li key={u.response_id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
                  <span className="font-medium">{fmt(t.evidenceAttempt, { name: names.get(r.persona_snapshot_id) ?? "", task: r.question_position + 1 })}</span>
                  <TaskOutcomeBadge outcome={r.task_outcome} />
                  <span className={cn("min-w-0 flex-1 basis-60", u.reason ? "text-muted-foreground" : "text-amber-800")}>{u.reason ?? t.unexplained}</span>
                  {target && (
                    <button type="button" onClick={() => setOpen(target)} className="inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                      <Play className="size-3" aria-hidden /> {t.replay}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <AttemptViewer participants={participants} responses={responses} steps={steps} open={open} setOpen={setOpen} />
    </div>
  );
}
