"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Maximize2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { SyntheticBadge } from "@/components/badges";
import { TaskOutcomeBadge } from "./task-outcome-badge";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import type { Messages } from "@/i18n/messages";
import enRuns from "@/i18n/messages/en/runs";
import { api, toastError } from "@/lib/api-client";
import type { BrowserStepRow, ResponseRow } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export type StepView = BrowserStepRow & { screenshot_url: string | null };

const STEP_OUTCOME: Record<string, string> = {
  success: "text-emerald-700",
  error: "text-rose-700",
  rejected: "text-amber-700",
  blocked: "text-rose-700",
  denied: "text-rose-700",
  awaiting_approval: "text-amber-700",
};

type RunsMessages = Messages["runs"];

/** Localized label for a step outcome such as "awaiting_approval". */
function stepOutcomeLabel(t: RunsMessages, outcome: string) {
  return (t.usability.stepOutcome as Record<string, string>)[outcome] ?? outcome.replace("_", " ");
}

/** One persona's attempt at one task: outcome, narrative and the recorded step timeline. */
export function AttemptCard({
  response,
  personaName,
  task,
  steps,
  highlight,
}: {
  response: ResponseRow;
  personaName: string;
  task?: string;
  steps: StepView[];
  highlight?: boolean;
}) {
  const t = useMessages().runs;
  const u = t.usability;
  const actionTypes: Record<string, string> = u.actionType;
  const [shot, setShot] = useState<string | null>(null);
  return (
    <div id={`response-${response.id}`} className={cn("space-y-2.5 rounded-xl border bg-card p-4 text-sm", highlight && "ring-2 ring-primary")}>
      <div className="flex flex-wrap items-center gap-2">
        <PersonaAvatar name={personaName} seed={response.synthetic_user_id ?? personaName} size="sm" />
        <span className="font-medium">{personaName}</span>
        <SyntheticBadge />
        <span className="font-mono text-[11px] text-muted-foreground">{fmt(u.task, { number: response.question_position + 1 })}</span>
        <TaskOutcomeBadge outcome={response.task_outcome} />
        <span className="text-xs text-muted-foreground">{fmt(u.steps, { count: response.steps_taken })}</span>
      </div>
      {task && <p className="text-xs text-muted-foreground">{task}</p>}
      {response.status === "pending" && <p className="text-xs text-muted-foreground">{u.waiting}</p>}
      {response.status === "running" && <p className="text-xs text-primary">{fmt(u.inProgress, { count: response.steps_taken })}</p>}
      {response.response && <p className="whitespace-pre-line leading-relaxed">{response.response}</p>}
      {response.error && response.status === "failed" && <p className="text-xs text-destructive">{response.error}</p>}
      {steps.length > 0 && (
        <details className="text-xs" open={highlight}>
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{fmt(u.recordedSteps, { count: steps.length })}</summary>
          <ol className="mt-2 space-y-2">
            {steps.map((s) => (
              <li key={s.id} className="flex gap-3 rounded-lg border p-2">
                {s.screenshot_url ? (
                  <button type="button" onClick={() => setShot(s.screenshot_url)} className="shrink-0" aria-label={fmt(u.screenshotOfStep, { number: s.step_index + 1 })}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                    <img src={s.screenshot_url} alt="" className="h-16 w-26 rounded border object-cover object-top" />
                  </button>
                ) : (
                  <div className="h-16 w-26 shrink-0 rounded border bg-muted" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p>
                    <span className="font-mono text-muted-foreground">#{s.step_index + 1}</span>{" "}
                    <span className="font-medium">{actionTypes[s.action_type] ?? s.action_type}</span> {s.target_description}
                    {s.value && <span className="text-muted-foreground"> &ldquo;{s.value}&rdquo;</span>}{" "}
                    <span className={STEP_OUTCOME[s.outcome] ?? ""}>· {stepOutcomeLabel(t, s.outcome)}</span>
                  </p>
                  {s.ai_thought && <p className="text-muted-foreground">{fmt(u.thought, { text: s.ai_thought })}</p>}
                  {s.ai_confusion && <p className="text-amber-800">{fmt(u.confusion, { text: s.ai_confusion })}</p>}
                  {s.error && <p className="text-rose-700">{s.error}</p>}
                  {s.url_after && <p className="truncate text-muted-foreground">{s.url_after}</p>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
      {shot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" onClick={() => setShot(null)} role="dialog" aria-label={u.screenshot}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
          <img src={shot} alt={u.stepScreenshot} className="max-h-full max-w-full rounded-lg shadow-2xl" />
        </div>
      )}
    </div>
  );
}

/**
 * One line describing a recorded step, e.g. "Clicked 'Add to cart'".
 * Pass `useMessages().runs` for the UI language; defaults to English.
 */
export function describeStep(s: StepView, t: RunsMessages = enRuns) {
  const d = t.usability.describe;
  const target = (() => {
    if (s.action_type === "navigate") return s.value ?? s.url_after ?? d.aPage;
    if (s.action_type === "scroll") return s.value ?? "";
    return s.target_description ?? d.anElement;
  })();
  const template = (d.actions as Record<string, string>)[s.action_type];
  return (template ? fmt(template, { target }) : fmt(d.other, { action: s.action_type, target })).trim();
}

interface LiveTile {
  id: string;
  name: string;
  /** The attempt shown: the running one, else the latest finished one. */
  response: ResponseRow;
  state: "running" | "waiting" | "done";
  shot: string | null;
  last: StepView | undefined;
  doneCount: number;
  total: number;
}

/**
 * Live view of a usability run: one tile per participant with its latest screen and action.
 * Tiles stay after a participant finishes (showing the final screen and outcome), and any
 * tile can be enlarged; the enlarged view keeps updating.
 */
export function LivePanel({
  runId,
  responses,
  names,
  liveShots,
  steps,
  tasks,
  onDecided,
}: {
  runId: string;
  responses: ResponseRow[];
  names: Map<string, string>;
  liveShots: Record<string, string>;
  steps: StepView[];
  tasks: Map<number, string>;
  onDecided: () => void;
}) {
  const t = useMessages().runs;
  const u = t.usability;
  const [busy, setBusy] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  useEffect(() => {
    if (!focused) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFocused(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focused]);

  const byPersona = new Map<string, ResponseRow[]>();
  for (const r of responses) byPersona.set(r.persona_snapshot_id, [...(byPersona.get(r.persona_snapshot_id) ?? []), r]);

  const tiles: LiveTile[] = [...byPersona].flatMap(([id, list]) => {
    const running = list.find((r) => r.status === "running");
    const finished = list.filter((r) => r.status === "completed" || r.status === "failed").sort((a, b) => b.question_position - a.question_position);
    const response = running ?? finished[0];
    if (!response) return [];
    const own = steps.filter((s) => s.response_id === response.id).sort((a, b) => a.step_index - b.step_index);
    const lastShot = [...own].reverse().find((s) => s.screenshot_url)?.screenshot_url ?? null;
    return [
      {
        id,
        name: names.get(id) ?? t.participantFallback,
        response,
        state: running ? "running" : list.some((r) => r.status === "pending") ? "waiting" : "done",
        shot: (running && liveShots[response.id]) || lastShot,
        last: own.at(-1),
        doneCount: finished.length,
        total: list.length,
      },
    ];
  });
  if (!tiles.length) return null;

  async function decide(responseId: string, decision: "approved" | "denied") {
    setBusy(responseId);
    try {
      await api(`/api/runs/${runId}/approvals`, { method: "POST", body: { response_id: responseId, decision } });
      toast.success(decision === "approved" ? u.approvedToast : u.deniedToast);
      onDecided();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  const details = (tile: LiveTile, large = false) => {
    const approval = tile.state === "running" ? (tile.response.pending_approval as { description: string } | null) : null;
    return (
      <div className={cn("space-y-1.5 p-3", large ? "text-sm" : "text-xs")}>
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {tile.state === "running" && <span className="size-2 animate-pulse rounded-full bg-emerald-500" aria-label={u.live} />}
          {tile.name}
          <span className="font-normal text-muted-foreground">
            {fmt(u.liveTask, { number: tile.response.question_position + 1 })}
            {tile.state === "running" && fmt(u.liveStep, { count: tile.response.steps_taken })}
          </span>
          {tile.state !== "running" && <TaskOutcomeBadge outcome={tile.response.task_outcome} />}
          <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">
            {fmt(u.tasksDone, { done: tile.doneCount, total: tile.total })}
          </span>
        </p>
        <p className="line-clamp-2 text-muted-foreground">{tasks.get(tile.response.question_position)}</p>
        {tile.state === "waiting" && <p className="text-muted-foreground">{u.waitingNext}</p>}
        {tile.last && (
          <p className={cn(!large && "truncate")}>
            <span className="font-medium">{describeStep(tile.last, t)}</span>
            {tile.last.outcome !== "success" && <span className={STEP_OUTCOME[tile.last.outcome] ?? ""}> · {stepOutcomeLabel(t, tile.last.outcome)}</span>}
          </p>
        )}
        {tile.last?.ai_thought && <p className={cn("text-muted-foreground", !large && "line-clamp-2")}>&ldquo;{tile.last.ai_thought}&rdquo;</p>}
        {approval && (
          <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            <p className="flex gap-1.5 text-xs font-medium">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /> {fmt(u.approvalNeeded, { description: approval.description })}
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => decide(tile.response.id, "approved")} disabled={busy === tile.response.id}>
                {busy === tile.response.id ? <Loader2 className="animate-spin" /> : <Check />} {u.approve}
              </Button>
              <Button size="sm" variant="outline" onClick={() => decide(tile.response.id, "denied")} disabled={busy === tile.response.id}>
                <X /> {u.deny}
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const screen = (tile: LiveTile, className: string) =>
    tile.shot ? (
      // eslint-disable-next-line @next/next/no-img-element -- private signed URL
      <img src={tile.shot} alt={fmt(tile.state === "running" ? u.liveView : u.lastScreen, { name: tile.name })} className={cn("w-full bg-muted object-top", className)} />
    ) : (
      <div className={cn("flex w-full items-center justify-center bg-muted text-xs text-muted-foreground", className)}>{u.startingBrowser}</div>
    );

  const open = tiles.find((tile) => tile.id === focused);

  return (
    <>
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.id} className={cn("overflow-hidden rounded-xl border bg-card", tile.state === "done" && "opacity-90")}>
            <button
              type="button"
              onClick={() => setFocused(tile.id)}
              className="group relative block w-full"
              aria-label={fmt(u.enlargeScreen, { name: tile.name })}
            >
              {screen(tile, "aspect-[16/10] object-cover")}
              <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Maximize2 className="size-3" /> {u.enlarge}
              </span>
            </button>
            {details(tile)}
          </div>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 md:p-8" onClick={() => setFocused(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={fmt(u.screenOf, { name: open.name })}
            className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-auto bg-muted">{screen(open, "h-auto object-contain")}</div>
            <div className="flex items-start gap-2 border-t">
              <div className="min-w-0 flex-1">{details(open, true)}</div>
              <Button type="button" variant="ghost" size="icon" className="m-2" onClick={() => setFocused(null)} aria-label={u.close}>
                <X />
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
