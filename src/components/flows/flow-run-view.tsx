"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Ban, CheckCircle2, CircleDashed, CircleMinus, KeyRound, Loader2, TriangleAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { SyntheticNotice } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { SeverityBadge } from "@/components/reports/ux-issue-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import type { FlowRunDetail } from "@/lib/repo/flows";
import type { FlowStepState, TaskState } from "@/lib/research/flow-summary";
import { cn } from "@/lib/utils";

const STEP_LOOK: Record<FlowStepState, { icon: typeof CheckCircle2; cls: string; spin?: boolean }> = {
  waiting: { icon: CircleDashed, cls: "text-muted-foreground" },
  running: { icon: Loader2, cls: "text-primary", spin: true },
  passed: { icon: CheckCircle2, cls: "text-emerald-700" },
  partial: { icon: TriangleAlert, cls: "text-amber-700" },
  not_run: { icon: CircleMinus, cls: "text-muted-foreground" },
};
const TASK_LOOK: Record<TaskState, { icon: typeof CheckCircle2; cls: string }> = {
  done: { icon: CheckCircle2, cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  not_done: { icon: XCircle, cls: "bg-rose-50 text-rose-800 ring-rose-200" },
  not_run: { icon: CircleMinus, cls: "bg-muted text-muted-foreground ring-border" },
};

/** A flow run: each step's progress, then the summary across them. Polls until every report is in. */
export function FlowRunView({ initial }: { initial: FlowRunDetail }) {
  const t = useMessages().flows;
  const locale = useLocale();
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { flowRun, summary, previous } = data;
  const flow = flowRun.flows!;
  // Reports are written after a step's tasks, so keep polling until each step that ran has one.
  const settled =
    flowRun.status !== "running" && summary.steps.every((s) => s.state === "not_run" || s.state === "waiting" || s.issue_count !== null);

  useEffect(() => {
    if (settled) return;
    const timer = setInterval(async () => {
      try {
        setData(await api<FlowRunDetail>(`/api/flow-runs/${flowRun.id}`));
      } catch {
        /* transient polling errors are ignored */
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [settled, flowRun.id]);

  async function cancel() {
    if (!window.confirm(t.run.cancelConfirm)) return;
    setBusy(true);
    try {
      await api(`/api/flow-runs/${flowRun.id}/cancel`, { method: "POST" });
      toast.success(t.run.cancelled);
      setData(await api<FlowRunDetail>(`/api/flow-runs/${flowRun.id}`));
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  const broke = summary.broke_at;
  return (
    <>
      <PageHeader
        title={fmt(t.run.title, { flow: flow.name, number: flowRun.run_number })}
        description={`${t.status[flowRun.status as keyof typeof t.status] ?? flowRun.status} · ${fmt(t.detail.started, { date: formatDate(flowRun.created_at, locale) })}`}
        back={{ href: `/flows/${flow.id}`, label: t.run.backToFlow }}
        actions={
          flowRun.status === "running" && (
            <Button variant="outline" onClick={cancel} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Ban />} {t.run.cancel}
            </Button>
          )
        }
      />

      <section aria-label={t.run.progressTitle} className="mb-6">
        <ol className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
          {summary.steps.map((step, i) => {
            const look = STEP_LOOK[step.state];
            return (
              <li key={step.position} className="flex flex-col gap-2 lg:flex-1 lg:flex-row lg:items-center" data-testid="flow-step">
                <Card className="h-full flex-1 gap-2 p-4">
                  <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">{step.position + 1}</span>
                    {step.login_label && (
                      <span className="flex items-center gap-1">
                        <KeyRound className="size-3" /> {step.login_label}
                      </span>
                    )}
                  </p>
                  <p className="font-medium">{step.name}</p>
                  <p className={cn("flex items-center gap-1.5 text-sm", look.cls)}>
                    <look.icon className={cn("size-4", look.spin && "animate-spin")} /> {t.run.state[step.state]}
                  </p>
                  {(step.state === "passed" || step.state === "partial") && (
                    <p className="text-xs text-muted-foreground">
                      {fmt(t.run.tasksDone, { done: step.tasks_done, total: step.tasks.length })} ·{" "}
                      {step.issue_count === null ? t.run.reportPending : plural(t.run.issues, step.issue_count)}
                    </p>
                  )}
                  {step.run_id && (
                    <Link href={`/runs/${step.run_id}`} className="mt-auto text-sm font-medium text-primary hover:underline">
                      {t.run.openStep}
                    </Link>
                  )}
                </Card>
                {i < summary.steps.length - 1 && <ArrowRight aria-hidden className="mx-auto size-4 shrink-0 rotate-90 text-muted-foreground lg:rotate-0" />}
              </li>
            );
          })}
        </ol>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t.run.summaryTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 text-sm">
          <div
            className={cn(
              "space-y-2 rounded-lg border p-3",
              summary.outcome === "passed" && "border-emerald-200 bg-emerald-50 text-emerald-950",
              summary.outcome === "broke" && "border-amber-200 bg-amber-50 text-amber-950",
            )}
          >
            <p className="font-medium">
              {summary.outcome === "broke" && broke
                ? fmt(t.run.outcome.broke, { step: broke.step + 1, name: broke.step_name })
                : t.run.outcome[summary.outcome]}
            </p>
            {broke && (
              <>
                <p>{fmt(t.run.brokeTask, { n: broke.task + 1, task: broke.task_text })}</p>
                {broke.tester && (
                  <p>
                    <span className="text-muted-foreground">
                      {fmt(t.run.brokeTester, { tester: broke.tester, outcome: t.outcomeLabel[broke.outcome as keyof typeof t.outcomeLabel] ?? broke.outcome ?? "" })}
                    </span>{" "}
                    {broke.note && <q className="italic">{broke.note}</q>}
                  </p>
                )}
                {flowRun.status === "stopped" && <p className="text-xs text-muted-foreground">{t.run.stoppedNote}</p>}
              </>
            )}
            {summary.outcome === "in_progress" && <p className="text-xs text-muted-foreground">{t.run.summaryPending}</p>}
          </div>

          <section className="space-y-2">
            <h3 className="font-medium">{t.run.pathTitle}</h3>
            <ol className="space-y-2">
              {summary.steps.map((step) => (
                <li key={step.position} className="flex flex-wrap items-center gap-2">
                  <span className="w-full text-xs text-muted-foreground sm:w-48 sm:shrink-0">
                    {fmt(t.run.stepColumn, { n: step.position + 1 })} · {step.login_label ?? step.name}
                  </span>
                  {step.tasks.map((task) => {
                    const look = TASK_LOOK[task.state];
                    return (
                      <span
                        key={task.position}
                        title={task.text}
                        className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1", look.cls)}
                      >
                        <look.icon className="size-3 shrink-0" />
                        <span className="truncate">
                          {task.position + 1}. {task.text}
                        </span>
                        <span className="sr-only">({t.run.taskState[task.state]})</span>
                      </span>
                    );
                  })}
                </li>
              ))}
            </ol>
          </section>

          <section className="space-y-2">
            <h3 className="font-medium">{t.run.topIssuesTitle}</h3>
            {summary.top_issues.length ? (
              <ol className="space-y-2">
                {summary.top_issues.map((issue, i) => (
                  <li key={i} className="space-y-1 rounded-lg border p-3">
                    <p className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={issue.severity} />
                      <span className="font-medium">{issue.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {fmt(t.run.stepColumn, { n: issue.step + 1 })} · {issue.step_name}
                      </span>
                    </p>
                    <p className="text-muted-foreground">{issue.what_happened}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground">{t.run.noIssues}</p>
            )}
          </section>

          {summary.comparison && previous && (
            <p className="text-xs text-muted-foreground">
              {fmt(t.run.compare, {
                number: previous.run_number,
                new: summary.comparison.new,
                recurring: summary.comparison.recurring,
                notSeen: summary.comparison.not_seen,
              })}
            </p>
          )}
          <SyntheticNotice>{t.run.synthetic}</SyntheticNotice>
        </CardContent>
      </Card>
    </>
  );
}
