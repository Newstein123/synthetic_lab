"use client";

import { useState } from "react";
import { Check, Loader2, MonitorPlay, ShieldAlert, X } from "lucide-react";
import { RunStatusBadge } from "@/components/badges";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { api, toastError } from "@/lib/api-client";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { describeAction, lookup, OUTCOME_STYLES, screenshotUrl } from "./run-utils";

export function LivePanel({ data, onChanged }: { data: RunDetail; onChanged: () => void }) {
  const l = lookup(data);
  const [deciding, setDeciding] = useState<string | null>(null);

  async function decide(sessionId: string, approved: boolean) {
    setDeciding(sessionId);
    try {
      await api(`/api/runs/${data.run.id}/approve`, { method: "POST", body: { session_id: sessionId, approved } });
      onChanged();
    } catch (err) {
      toastError(err);
    } finally {
      setDeciding(null);
    }
  }

  if (data.run.status === "queued") {
    return (
      <Card className="mb-6 flex-row items-center gap-3 p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Launching isolated browser sessions…
      </Card>
    );
  }
  if (data.run.status === "analyzing") {
    return (
      <Card className="mb-6 flex-row items-center gap-3 p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" /> Browser sessions finished. Analyzing recorded evidence
        and generating findings…
      </Card>
    );
  }

  return (
    <div className="mb-6 space-y-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        Live execution — updates every 1.5s
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {data.sessions.map((session) => {
          const user = l.user(session.synthetic_user_id);
          const done = session.task_results.filter((r) => r.status === "completed" || r.status === "failed").length;
          const currentTask = session.current_task_id ? l.task(session.current_task_id) : null;
          const recent = data.actions.filter((a) => a.session_id === session.id).slice(-4).reverse();
          const shot = l.shot(session.last_screenshot_id);
          return (
            <Card key={session.id} className="gap-4 p-5">
              <div className="flex items-center gap-3">
                {user && <PersonaAvatar name={user.name} color={user.avatar_color} size="sm" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{user?.name ?? "Synthetic user"}</div>
                  <div className="truncate text-xs text-muted-foreground">{user?.archetype}</div>
                </div>
                <RunStatusBadge status={session.status} />
              </div>

              {session.pending_approval && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                    <ShieldAlert className="size-4" /> Approval required
                  </div>
                  <p className="mt-1 text-sm text-amber-900">{session.pending_approval.description}</p>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => decide(session.id, true)} disabled={deciding === session.id}>
                      <Check /> Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => decide(session.id, false)} disabled={deciding === session.id}>
                      <X /> Deny
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="truncate text-muted-foreground">
                    {currentTask ? (
                      <>
                        Task {currentTask.position + 1}: <span className="text-foreground">{currentTask.title}</span> · step{" "}
                        {session.current_step}/{data.scenario?.max_steps_per_task}
                      </>
                    ) : session.status === "pending" ? (
                      "Waiting for a browser slot"
                    ) : (
                      "Finished"
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {done}/{data.tasks.length} tasks
                  </span>
                </div>
                <Progress value={(done / Math.max(1, data.tasks.length)) * 100} />
              </div>

              <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
                <div className="overflow-hidden rounded-lg border bg-muted">
                  {shot ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={screenshotUrl(shot.id)} alt={`Browser view: ${shot.page_title}`} className="aspect-[16/10] w-full object-cover object-top" />
                  ) : (
                    <div className="flex aspect-[16/10] items-center justify-center text-muted-foreground">
                      <MonitorPlay className="size-6" />
                    </div>
                  )}
                </div>
                <ul className="space-y-1.5 text-xs">
                  {recent.length === 0 && <li className="text-muted-foreground">No actions yet</li>}
                  {recent.map((a) => (
                    <li key={a.id} className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className={cn("rounded px-1 py-px text-[10px] font-medium", OUTCOME_STYLES[a.outcome])}>{a.outcome}</span>
                        <span className="truncate font-medium">{describeAction(a)}</span>
                      </div>
                      {a.ai_reasoning && <p className="line-clamp-2 text-muted-foreground">{a.ai_reasoning}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
