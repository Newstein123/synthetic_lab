"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { describeStep, type StepView } from "@/components/runs/usability";
import { TaskOutcomeBadge } from "@/components/runs/task-outcome-badge";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import type { ResponseRow } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export interface AttemptScreensTask {
  position: number;
  text: string;
}

/**
 * Final screen of every task attempt, grouped by task. Clicking a screen opens a
 * step-by-step viewer of that attempt's recorded screenshots.
 */
export function AttemptScreens({
  tasks,
  participants,
  responses,
  steps,
}: {
  tasks: AttemptScreensTask[];
  participants: { snapshot_id: string; name: string }[];
  responses: ResponseRow[];
  steps: StepView[];
}) {
  const t = useMessages().reports;
  const [open, setOpen] = useState<OpenAttempt | null>(null);
  const stepsOf = (id: string) => screenshotSteps(steps, id);

  return (
    <div className="space-y-5">
      {tasks.map((task) => (
        <div key={task.position} className="space-y-2 print:break-inside-avoid">
          <p className="text-sm font-medium">
            {fmt(t.taskHeading, { n: task.position + 1 })} <span className="font-normal text-muted-foreground">{task.text}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const r = responses.find((x) => x.question_position === task.position && x.persona_snapshot_id === p.snapshot_id);
              if (!r) return null;
              const list = stepsOf(r.id);
              const last = list.at(-1);
              return (
                <figure key={p.snapshot_id} className="overflow-hidden rounded-xl border">
                  {last ? (
                    <button
                      type="button"
                      className="block w-full bg-muted"
                      onClick={() => setOpen({ responseId: r.id, index: list.length - 1 })}
                      aria-label={fmt(t.viewSteps, { name: p.name, n: task.position + 1 })}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                      <img src={last.screenshot_url!} alt="" className="aspect-[16/10] w-full object-cover object-top" />
                    </button>
                  ) : (
                    <div className="flex aspect-[16/10] items-center justify-center bg-muted text-xs text-muted-foreground">{t.noScreenshot}</div>
                  )}
                  <figcaption className="flex flex-wrap items-center gap-1.5 p-2.5 text-xs">
                    <span className="text-sm font-medium">{p.name}</span>
                    <TaskOutcomeBadge outcome={r.task_outcome} />
                    <span className="ml-auto text-muted-foreground">
                      {plural(t.steps, r.steps_taken)}
                      {list.length > 0 && plural(t.screens, list.length)}
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      ))}

      <AttemptViewer participants={participants} responses={responses} steps={steps} open={open} setOpen={setOpen} />
    </div>
  );
}

export interface OpenAttempt {
  responseId: string;
  index: number;
}

/** Recorded steps of one attempt that have a screenshot, in order. */
export function screenshotSteps(steps: StepView[], responseId: string) {
  return steps.filter((s) => s.response_id === responseId && s.screenshot_url).sort((a, b) => a.step_index - b.step_index);
}

/** Step-by-step viewer of one attempt's recorded screenshots. */
export function AttemptViewer({
  participants,
  responses,
  steps,
  open,
  setOpen,
}: {
  participants: { snapshot_id: string; name: string }[];
  responses: ResponseRow[];
  steps: StepView[];
  open: OpenAttempt | null;
  setOpen: Dispatch<SetStateAction<OpenAttempt | null>>;
}) {
  const messages = useMessages();
  const t = messages.reports;
  const names = new Map(participants.map((p) => [p.snapshot_id, p.name]));
  const current = open ? responses.find((r) => r.id === open.responseId) : undefined;
  const shots = open ? screenshotSteps(steps, open.responseId) : [];
  const shot = open ? shots[open.index] : undefined;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => o && { ...o, index: Math.min(o.index + 1, shots.length - 1) });
      if (e.key === "ArrowLeft") setOpen((o) => o && { ...o, index: Math.max(o.index - 1, 0) });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, shots.length, setOpen]);

  if (!open || !current || !shot) return null;
  return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 md:p-8 print:hidden" onClick={() => setOpen(null)}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={fmt(t.dialogLabel, { name: names.get(current.persona_snapshot_id) ?? "", n: current.question_position + 1 })}
          className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="min-h-0 flex-1 overflow-auto bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
            <img src={shot.screenshot_url!} alt={fmt(t.stepAlt, { n: shot.step_index + 1 })} className="h-auto w-full object-contain" />
          </div>
          <div className="flex items-start gap-3 border-t p-3 text-sm">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-1.5 font-medium">
                {names.get(current.persona_snapshot_id)}
                <span className="font-normal text-muted-foreground">
                  {fmt(t.screenOf, { task: current.question_position + 1, n: open.index + 1, total: shots.length })}
                </span>
                <TaskOutcomeBadge outcome={current.task_outcome} />
              </p>
              <p>
                <span className="font-mono text-xs text-muted-foreground">#{shot.step_index + 1}</span> {describeStep(shot, messages.runs)}
                {shot.outcome !== "success" && <span className="text-amber-700"> · {t.stepOutcome[shot.outcome] ?? shot.outcome.replace("_", " ")}</span>}
              </p>
              {shot.ai_thought && <p className="text-muted-foreground">&ldquo;{shot.ai_thought}&rdquo;</p>}
              {shot.ai_confusion && <p className="text-amber-800">{fmt(t.confusion, { text: shot.ai_confusion })}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t.previousScreen}
                disabled={open.index === 0}
                onClick={() => setOpen({ ...open, index: open.index - 1 })}
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t.nextScreen}
                disabled={open.index >= shots.length - 1}
                onClick={() => setOpen({ ...open, index: open.index + 1 })}
              >
                <ChevronRight />
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label={t.close} onClick={() => setOpen(null)}>
                <X />
              </Button>
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-t p-2">
            {shots.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setOpen({ ...open, index: i })}
                aria-label={fmt(t.screenN, { n: i + 1 })}
                className={cn("shrink-0 overflow-hidden rounded border-2", i === open.index ? "border-primary" : "border-transparent opacity-70 hover:opacity-100")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                <img src={s.screenshot_url!} alt="" className="h-12 w-20 object-cover object-top" />
              </button>
            ))}
          </div>
        </div>
      </div>
  );
}
