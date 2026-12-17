"use client";

import { useState } from "react";
import { Brain, Eye, Lightbulb, SearchCheck } from "lucide-react";
import { SeverityBadge, SourceTag } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Card } from "@/components/ui/card";
import type { FindingRow, ScreenshotRow } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { describeAction, lookup, OUTCOME_STYLES, screenshotUrl } from "./run-utils";
import { ScreenshotDialog } from "./screenshot-dialog";

const CATEGORY_LABEL: Record<FindingRow["category"], string> = {
  task_failure: "Task failure",
  repeated_actions: "Repeated actions",
  navigation: "Navigation difficulty",
  confusing_element: "Confusing element",
  error_handling: "Error handling",
  content: "Content & labels",
  other: "Other",
};

export function FindingCard({ finding, data }: { finding: FindingRow; data: RunDetail }) {
  const l = lookup(data);
  const [open, setOpen] = useState<ScreenshotRow | null>(null);
  const [showTrace, setShowTrace] = useState(false);
  const actions = finding.evidence.action_ids
    .map((id) => data.actions.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const shots = finding.evidence.screenshot_ids.map((id) => l.shot(id)).filter((s): s is ScreenshotRow => Boolean(s));
  const recs = data.recommendations.filter((r) => r.finding_id === finding.id);
  const users = finding.evidence.synthetic_user_ids.map((id) => l.user(id)).filter(Boolean);

  return (
    <Card className="gap-0 p-0">
      <div className="space-y-2 border-b p-5">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{CATEGORY_LABEL[finding.category]}</span>
          {finding.source === "demo" ? <DemoBadge /> : <SourceTag kind={finding.source === "ai" ? "ai" : "rule"} />}
          <div className="ml-auto flex -space-x-1.5">
            {users.map((u) => u && <PersonaAvatar key={u.id} name={u.name} color={u.avatar_color} size="sm" className="ring-2 ring-card" />)}
          </div>
        </div>
        <h3 className="text-base font-semibold">{finding.title}</h3>
        <p className="text-sm text-muted-foreground">{finding.description}</p>
      </div>

      <div className="grid gap-0 md:grid-cols-2">
        <div className="space-y-3 border-b p-5 md:border-r">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
            <Eye className="size-3.5" /> Evidence observed
          </div>
          <p className="text-sm">{finding.evidence.observed}</p>
          {finding.evidence.observed_source === "ai_summary" && (
            <p className="text-[11px] text-muted-foreground">
              Summary of the recorded trace; check it against the linked actions and screenshots.
            </p>
          )}
          {shots.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {shots.slice(0, 4).map((s) => (
                <button key={s.id} onClick={() => setOpen(s)} className="shrink-0 overflow-hidden rounded-md border" aria-label="Open evidence screenshot">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={screenshotUrl(s.id)} alt="" className="h-20 w-32 object-cover object-top" />
                </button>
              ))}
            </div>
          )}
          {actions.length > 0 && (
            <div>
              <button className="text-xs font-medium text-primary hover:underline" onClick={() => setShowTrace((v) => !v)}>
                {showTrace ? "Hide" : "Show"} action trace ({actions.length})
              </button>
              {showTrace && (
                <ol className="mt-2 space-y-1 rounded-md bg-muted/60 p-2 font-mono text-[11px]">
                  {actions.map((a) => {
                    const u = l.user(l.session(a.session_id)?.synthetic_user_id ?? "");
                    return (
                      <li key={a.id} className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted-foreground">{u?.name.split(" ")[0]} #{a.step_index + 1}</span>
                        <span>{describeAction(a)}</span>
                        <span className={cn("rounded px-1", OUTCOME_STYLES[a.outcome])}>{a.outcome}</span>
                        {a.error && <span className="text-red-700">{a.error}</span>}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>
        <div className="space-y-3 border-b p-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-violet-700 uppercase">
            <Brain className="size-3.5" /> AI interpretation
          </div>
          {finding.ai_interpretation ? (
            <p className="text-sm">{finding.ai_interpretation}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              None — this finding was produced by a deterministic rule over the recorded actions.
            </p>
          )}
        </div>
      </div>

      {recs.length > 0 && (
        <div className="space-y-2 p-5">
          {recs.map((r) => (
            <div key={r.id} className="flex gap-3">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
              <div className="text-sm">
                <div className="font-medium">
                  Recommended: {r.title}{" "}
                  <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">{r.effort} effort</span>
                </div>
                <p className="text-muted-foreground">{r.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      <ScreenshotDialog shot={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

export function FindingsList({ data }: { data: RunDetail }) {
  const [filter, setFilter] = useState<string>("all");
  if (data.findings.length === 0) {
    return (
      <EmptyState
        icon={SearchCheck}
        title={data.run.analysis_status === "running" ? "Analyzing evidence…" : "No findings"}
        description="Findings are generated from recorded actions and screenshots after a run completes."
      />
    );
  }
  const visible = filter === "all" ? data.findings : data.findings.filter((f) => f.severity === filter);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["all", "critical", "high", "medium", "low"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm capitalize transition-colors",
              filter === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {s} {s !== "all" && `(${data.findings.filter((f) => f.severity === s).length})`}
          </button>
        ))}
      </div>
      {visible.map((f) => (
        <FindingCard key={f.id} finding={f} data={data} />
      ))}
    </div>
  );
}
