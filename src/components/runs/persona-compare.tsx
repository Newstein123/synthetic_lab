"use client";

import { useState } from "react";
import { MessageCircleWarning } from "lucide-react";
import { SourceTag, TaskOutcomeBadge } from "@/components/badges";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Trait } from "@/components/synthetic-users/persona-card";
import { Card } from "@/components/ui/card";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { describeAction, OUTCOME_STYLES } from "./run-utils";

export function PersonaCompare({ data }: { data: RunDetail }) {
  const [taskId, setTaskId] = useState(data.tasks[0]?.id ?? "");
  const comparison = data.run.report?.persona_comparison ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.sessions.map((s) => {
          const u = data.syntheticUsers.find((x) => x.id === s.synthetic_user_id);
          const actions = data.actions.filter((a) => a.session_id === s.id);
          const completed = s.task_results.filter((r) => r.status === "completed").length;
          const problems = actions.filter((a) => a.outcome !== "success").length;
          const confusions = actions.filter((a) => a.ai_confusion).length;
          const summary = comparison.find((c) => c.synthetic_user_id === s.synthetic_user_id)?.summary;
          return (
            <Card key={s.id} className="gap-4 p-5">
              <div className="flex items-center gap-3">
                {u && <PersonaAvatar name={u.name} color={u.avatar_color} />}
                <div className="min-w-0">
                  <div className="truncate font-semibold">{u?.name ?? "Deleted profile"}</div>
                  <div className="truncate text-sm text-primary">{u?.archetype}</div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <Trait label="Done" value={`${completed}/${data.tasks.length}`} />
                <Trait label="Actions" value={String(actions.length)} />
                <Trait label="Problems" value={String(problems)} />
                <Trait label="Confused" value={String(confusions)} />
              </div>
              {summary && (
                <div className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-sm">
                  <SourceTag kind={data.run.report?.generated_by === "ai" ? "ai" : "rule"} />
                  <p>{summary}</p>
                </div>
              )}
              {s.error && <p className="text-xs text-red-700">Session error: {s.error}</p>}
            </Card>
          );
        })}
      </div>

      <div>
        <h3 className="mb-3 font-semibold">Compare synthetic users on the same task</h3>
        <div className="mb-4 flex flex-wrap gap-2">
          {data.tasks.map((t) => (
            <button
              key={t.id}
              onClick={() => setTaskId(t.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors",
                taskId === t.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {t.position + 1}. {t.title}
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {data.sessions.map((s) => {
            const u = data.syntheticUsers.find((x) => x.id === s.synthetic_user_id);
            const result = s.task_results.find((r) => r.task_id === taskId);
            const steps = data.actions.filter((a) => a.session_id === s.id && a.task_id === taskId);
            return (
              <Card key={s.id} className="gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {u && <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />}
                    {u?.name}
                  </div>
                  {result && <TaskOutcomeBadge status={result.status} />}
                </div>
                {result?.reason && (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Outcome: </span>
                    {result.reason}
                  </p>
                )}
                <ol className="space-y-2 border-l-2 border-muted pl-3">
                  {steps.length === 0 && <li className="text-xs text-muted-foreground">No actions recorded.</li>}
                  {steps.map((a) => (
                    <li key={a.id} className="relative text-xs">
                      <span className="absolute top-1.5 -left-[17px] size-2 rounded-full border-2 border-background bg-primary" />
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground tabular-nums">{a.step_index + 1}.</span>
                        <span className="font-medium">{describeAction(a)}</span>
                        {a.outcome !== "success" && (
                          <span className={cn("rounded px-1 text-[10px]", OUTCOME_STYLES[a.outcome])}>{a.outcome}</span>
                        )}
                      </div>
                      {a.ai_confusion && (
                        <p className="mt-0.5 flex gap-1 text-amber-800">
                          <MessageCircleWarning className="mt-px size-3 shrink-0" />
                          <span>
                            <em>AI persona note:</em> {a.ai_confusion}
                          </span>
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
                <p className="mt-auto border-t pt-2 text-xs text-muted-foreground tabular-nums">
                  {steps.length} steps · {steps.filter((a) => a.outcome !== "success").length} problems
                </p>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
