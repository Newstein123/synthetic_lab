"use client";

import { Sparkles } from "lucide-react";
import { SEVERITY_STYLES, SeverityBadge, SourceTag, TaskOutcomeBadge } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Severity } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";

export function TaskMatrix({ data }: { data: RunDetail }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Task</th>
            {data.sessions.map((s) => {
              const u = data.syntheticUsers.find((x) => x.id === s.synthetic_user_id);
              return (
                <th key={s.id} className="px-2 py-2 font-medium">
                  <div className="flex items-center gap-2">
                    {u && <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />}
                    <div className="leading-tight">
                      <div className="text-foreground">{u?.name}</div>
                      <div className="font-normal">{u?.archetype}</div>
                    </div>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.tasks.map((t) => (
            <tr key={t.id} className="border-b last:border-0">
              <td className="py-3 pr-4 font-medium">
                <span className="mr-2 text-muted-foreground">{t.position + 1}.</span>
                {t.title}
              </td>
              {data.sessions.map((s) => {
                const r = s.task_results.find((x) => x.task_id === t.id);
                return (
                  <td key={s.id} className="px-2 py-3 align-top">
                    {r ? (
                      <div className="space-y-1">
                        <TaskOutcomeBadge status={r.status} />
                        <div className="text-xs text-muted-foreground tabular-nums">{r.steps} steps</div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RunSummary({
  data,
  severityCounts,
  onOpenFindings,
}: {
  data: RunDetail;
  severityCounts: { severity: Severity; count: number }[];
  onOpenFindings: () => void;
}) {
  const report = data.run.report;
  const maxCount = Math.max(1, ...severityCounts.map((s) => s.count));
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" /> Executive summary
            </CardTitle>
            {report &&
              (report.generated_by === "demo" ? (
                <DemoBadge />
              ) : (
                <SourceTag kind={report.generated_by === "ai" ? "ai" : "rule"} />
              ))}
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {report ? (
              <>
                <p className="leading-relaxed">{report.executive_summary}</p>
                {report.strengths.length > 0 && (
                  <div>
                    <div className="mb-1 text-xs font-medium text-muted-foreground">What worked</div>
                    <ul className="list-disc space-y-0.5 pl-5">
                      {report.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">
                {data.run.analysis_status === "running" ? "Analysis in progress…" : "The summary is generated after the run finishes."}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Task outcomes by synthetic user</CardTitle>
          </CardHeader>
          <CardContent>
            <TaskMatrix data={data} />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Findings by severity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {severityCounts.map(({ severity, count }) => (
              <div key={severity} className="flex items-center gap-3 text-sm">
                <span className="w-16 capitalize">{severity}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", SEVERITY_STYLES[severity].bar)} style={{ width: `${(count / maxCount) * 100}%` }} />
                </div>
                <span className="w-6 text-right tabular-nums">{count}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Top findings</CardTitle>
            <Button variant="link" size="sm" onClick={onOpenFindings}>
              View all
            </Button>
          </CardHeader>
          <CardContent>
            {data.findings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No findings recorded.</p>
            ) : (
              <ul className="space-y-3">
                {data.findings.slice(0, 4).map((f) => (
                  <li key={f.id} className="space-y-1">
                    <SeverityBadge severity={f.severity} />
                    <p className="text-sm leading-snug font-medium">{f.title}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
