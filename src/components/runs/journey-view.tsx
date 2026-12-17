"use client";

import { useState } from "react";
import { ArrowRight, Brain, Eye, ImageOff, MessageCircleWarning } from "lucide-react";
import { TaskOutcomeBadge } from "@/components/badges";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Card } from "@/components/ui/card";
import type { ScreenshotRow } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { describeAction, lookup, OUTCOME_STYLES, screenshotUrl } from "./run-utils";
import { ScreenshotDialog } from "./screenshot-dialog";

export function JourneyView({ data }: { data: RunDetail }) {
  const [sessionId, setSessionId] = useState(data.sessions[0]?.id ?? "");
  const [open, setOpen] = useState<ScreenshotRow | null>(null);
  const l = lookup(data);
  const session = l.session(sessionId);

  if (!session) return <p className="text-sm text-muted-foreground">No sessions in this run.</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {data.sessions.map((s) => {
          const u = l.user(s.synthetic_user_id);
          return (
            <button
              key={s.id}
              onClick={() => setSessionId(s.id)}
              className={cn(
                "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors",
                s.id === sessionId ? "border-primary bg-accent" : "hover:bg-muted",
              )}
            >
              {u && <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />}
              {u?.name ?? "Synthetic user"}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Eye className="size-3.5" /> <strong className="text-foreground">Observed</strong> = recorded by the browser
        </span>
        <span className="flex items-center gap-1">
          <Brain className="size-3.5 text-violet-600" /> <strong className="text-violet-700">AI</strong> = the planner&apos;s
          reasoning, in persona
        </span>
      </div>

      {data.tasks.map((task) => {
        const result = session.task_results.find((r) => r.task_id === task.id);
        const steps = data.actions.filter((a) => a.session_id === session.id && a.task_id === task.id);
        return (
          <Card key={task.id} className="gap-0 p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
              <div className="font-medium">
                <span className="text-muted-foreground">Task {task.position + 1}:</span> {task.title}
              </div>
              {result && <TaskOutcomeBadge status={result.status} />}
            </div>
            {result?.reason && (
              <p className="border-b bg-muted/40 px-5 py-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Completion check:</span> {result.reason}
                {result.verified_by && ` (${result.verified_by.replace("_", " ")})`}
              </p>
            )}
            <ol className="divide-y">
              {steps.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">No actions recorded.</li>}
              {steps.map((a) => {
                const shot = l.shot(a.screenshot_id);
                return (
                  <li key={a.id} className="grid gap-4 px-5 py-4 md:grid-cols-[180px_1fr]">
                    <button
                      className="group relative overflow-hidden rounded-md border bg-muted disabled:cursor-default"
                      onClick={() => shot && setOpen(shot)}
                      disabled={!shot}
                      aria-label="Open screenshot"
                    >
                      {shot ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={screenshotUrl(shot.id)} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover object-top transition-transform group-hover:scale-105" />
                      ) : (
                        <div className="flex aspect-[16/10] flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground">
                          <ImageOff className="size-4" /> No screenshot
                        </div>
                      )}
                    </button>
                    <div className="min-w-0 space-y-2 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-foreground tabular-nums">Step {a.step_index + 1}</span>
                        <span className="font-medium">{describeAction(a)}</span>
                        <span className={cn("rounded px-1.5 py-px text-[11px] font-medium", OUTCOME_STYLES[a.outcome])}>{a.outcome}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{a.duration_ms}ms</span>
                      </div>
                      <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Eye className="mt-px size-3.5 shrink-0" />
                        <span className="min-w-0 break-all">
                          {a.url_before}
                          {a.url_after && a.url_after !== a.url_before && (
                            <>
                              {" "}
                              <ArrowRight className="inline size-3" /> {a.url_after}
                            </>
                          )}
                          {a.error && <span className="block text-red-700">Error: {a.error}</span>}
                        </span>
                      </div>
                      {a.ai_reasoning && (
                        <div className="flex items-start gap-1.5 rounded-md bg-violet-50 px-2 py-1.5 text-xs text-violet-900">
                          <Brain className="mt-px size-3.5 shrink-0 text-violet-600" />
                          <span>{a.ai_reasoning}</span>
                        </div>
                      )}
                      {a.ai_confusion && (
                        <div className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                          <MessageCircleWarning className="mt-px size-3.5 shrink-0" />
                          <span>
                            <strong>Persona confusion (AI):</strong> {a.ai_confusion}
                          </span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        );
      })}
      <ScreenshotDialog shot={open} onClose={() => setOpen(null)} />
    </div>
  );
}
