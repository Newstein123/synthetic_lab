"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Maximize2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { SyntheticBadge } from "@/components/badges";
import { TaskOutcomeBadge } from "./task-outcome-badge";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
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
  const [shot, setShot] = useState<string | null>(null);
  return (
    <div id={`response-${response.id}`} className={cn("space-y-2.5 rounded-xl border bg-card p-4 text-sm", highlight && "ring-2 ring-primary")}>
      <div className="flex flex-wrap items-center gap-2">
        <PersonaAvatar name={personaName} seed={response.synthetic_user_id ?? personaName} size="sm" />
        <span className="font-medium">{personaName}</span>
        <SyntheticBadge />
        <span className="font-mono text-[11px] text-muted-foreground">Task {response.question_position + 1}</span>
        <TaskOutcomeBadge outcome={response.task_outcome} />
        <span className="text-xs text-muted-foreground">{response.steps_taken} steps</span>
      </div>
      {task && <p className="text-xs text-muted-foreground">{task}</p>}
      {response.status === "pending" && <p className="text-xs text-muted-foreground">Waiting…</p>}
      {response.status === "running" && <p className="text-xs text-primary">In progress (step {response.steps_taken})…</p>}
      {response.response && <p className="whitespace-pre-line leading-relaxed">{response.response}</p>}
      {response.error && response.status === "failed" && <p className="text-xs text-destructive">{response.error}</p>}
      {steps.length > 0 && (
        <details className="text-xs" open={highlight}>
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Recorded steps ({steps.length})</summary>
          <ol className="mt-2 space-y-2">
            {steps.map((s) => (
              <li key={s.id} className="flex gap-3 rounded-lg border p-2">
                {s.screenshot_url ? (
                  <button type="button" onClick={() => setShot(s.screenshot_url)} className="shrink-0" aria-label={`Screenshot of step ${s.step_index + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                    <img src={s.screenshot_url} alt="" className="h-16 w-26 rounded border object-cover object-top" />
                  </button>
                ) : (
                  <div className="h-16 w-26 shrink-0 rounded border bg-muted" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p>
                    <span className="font-mono text-muted-foreground">#{s.step_index + 1}</span>{" "}
                    <span className="font-medium">{s.action_type}</span> {s.target_description}
                    {s.value && <span className="text-muted-foreground"> &ldquo;{s.value}&rdquo;</span>}{" "}
                    <span className={STEP_OUTCOME[s.outcome] ?? ""}>· {s.outcome.replace("_", " ")}</span>
                  </p>
                  {s.ai_thought && <p className="text-muted-foreground">Thought: {s.ai_thought}</p>}
                  {s.ai_confusion && <p className="text-amber-800">Confusion: {s.ai_confusion}</p>}
                  {s.error && <p className="text-rose-700">{s.error}</p>}
                  {s.url_after && <p className="truncate text-muted-foreground">{s.url_after}</p>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
      {shot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" onClick={() => setShot(null)} role="dialog" aria-label="Screenshot">
          {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
          <img src={shot} alt="Step screenshot" className="max-h-full max-w-full rounded-lg shadow-2xl" />
        </div>
      )}
    </div>
  );
}

const ACTION_VERB: Record<string, string> = {
  navigate: "Opened",
  click: "Clicked",
  fill: "Typed into",
  select: "Chose in",
  scroll: "Scrolled",
  wait: "Waited",
  finish: "Finished the task",
  error: "Error",
};

/** One line describing a recorded step, e.g. "Clicked 'Add to cart'". */
export function describeStep(s: StepView) {
  const verb = ACTION_VERB[s.action_type] ?? s.action_type;
  if (s.action_type === "navigate") return `${verb} ${s.value ?? s.url_after ?? "a page"}`;
  if (s.action_type === "scroll") return `${verb} ${s.value ?? ""}`.trim();
  if (s.action_type === "finish" || s.action_type === "error" || s.action_type === "wait") return verb;
  return `${verb} ${s.target_description ?? "an element"}`;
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
        name: names.get(id) ?? "Participant",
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
      toast.success(decision === "approved" ? "Action approved" : "Action denied");
      onDecided();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  const details = (t: LiveTile, large = false) => {
    const approval = t.state === "running" ? (t.response.pending_approval as { description: string } | null) : null;
    return (
      <div className={cn("space-y-1.5 p-3", large ? "text-sm" : "text-xs")}>
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {t.state === "running" && <span className="size-2 animate-pulse rounded-full bg-emerald-500" aria-label="Live" />}
          {t.name}
          <span className="font-normal text-muted-foreground">
            · Task {t.response.question_position + 1}
            {t.state === "running" && `, step ${t.response.steps_taken}`}
          </span>
          {t.state !== "running" && <TaskOutcomeBadge outcome={t.response.task_outcome} />}
          <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">
            {t.doneCount}/{t.total} tasks done
          </span>
        </p>
        <p className="line-clamp-2 text-muted-foreground">{tasks.get(t.response.question_position)}</p>
        {t.state === "waiting" && <p className="text-muted-foreground">Waiting to start the next task…</p>}
        {t.last && (
          <p className={cn(!large && "truncate")}>
            <span className="font-medium">{describeStep(t.last)}</span>
            {t.last.outcome !== "success" && <span className={STEP_OUTCOME[t.last.outcome] ?? ""}> · {t.last.outcome.replace("_", " ")}</span>}
          </p>
        )}
        {t.last?.ai_thought && <p className={cn("text-muted-foreground", !large && "line-clamp-2")}>&ldquo;{t.last.ai_thought}&rdquo;</p>}
        {approval && (
          <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            <p className="flex gap-1.5 text-xs font-medium">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /> Approval needed: {approval.description}
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => decide(t.response.id, "approved")} disabled={busy === t.response.id}>
                {busy === t.response.id ? <Loader2 className="animate-spin" /> : <Check />} Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => decide(t.response.id, "denied")} disabled={busy === t.response.id}>
                <X /> Deny
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const screen = (t: LiveTile, className: string) =>
    t.shot ? (
      // eslint-disable-next-line @next/next/no-img-element -- private signed URL
      <img src={t.shot} alt={`${t.state === "running" ? "Live view" : "Last screen"}: ${t.name}`} className={cn("w-full bg-muted object-top", className)} />
    ) : (
      <div className={cn("flex w-full items-center justify-center bg-muted text-xs text-muted-foreground", className)}>Starting browser…</div>
    );

  const open = tiles.find((t) => t.id === focused);

  return (
    <>
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.id} className={cn("overflow-hidden rounded-xl border bg-card", t.state === "done" && "opacity-90")}>
            <button
              type="button"
              onClick={() => setFocused(t.id)}
              className="group relative block w-full"
              aria-label={`Enlarge ${t.name}'s screen`}
            >
              {screen(t, "aspect-[16/10] object-cover")}
              <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Maximize2 className="size-3" /> Enlarge
              </span>
            </button>
            {details(t)}
          </div>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 md:p-8" onClick={() => setFocused(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${open.name}'s screen`}
            className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-auto bg-muted">{screen(open, "h-auto object-contain")}</div>
            <div className="flex items-start gap-2 border-t">
              <div className="min-w-0 flex-1">{details(open, true)}</div>
              <Button type="button" variant="ghost" size="icon" className="m-2" onClick={() => setFocused(null)} aria-label="Close">
                <X />
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
