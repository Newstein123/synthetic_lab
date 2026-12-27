"use client";

import Link from "next/link";
import { ArrowRight, Ban, CheckCircle2, CircleDashed, KeyRound, Loader2, OctagonX, Workflow } from "lucide-react";
import { fmt, plural } from "@/i18n/format";
import { useLocale, useMessages } from "@/i18n/client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FlowListEntry {
  id: string;
  name: string;
  project: { id: string; name: string } | null;
  steps: { name: string; login_label: string | null }[];
  last_run: { id: string; run_number: number; status: string; created_at: string } | null;
}

const STATUS: Record<string, { cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  running: { cls: "bg-indigo-100 text-indigo-700", icon: Loader2 },
  finished: { cls: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
  stopped: { cls: "bg-amber-100 text-amber-800", icon: OctagonX },
  cancelled: { cls: "bg-slate-200 text-slate-700", icon: Ban },
  never: { cls: "bg-slate-100 text-slate-600", icon: CircleDashed },
};

export function FlowStatusPill({ status }: { status: string | null }) {
  const t = useMessages().flows;
  const key = status ?? "never";
  const s = STATUS[key] ?? STATUS.never;
  const label = status ? (t.status[status as keyof typeof t.status] ?? status) : t.never;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", s.cls)}>
      <s.icon className={cn("size-3", key === "running" && "animate-spin")} />
      {label}
    </span>
  );
}

/** Flows as cards, each showing its steps as a chain so the journey reads at a glance. */
export function FlowList({ flows, showProject = true }: { flows: FlowListEntry[]; showProject?: boolean }) {
  const t = useMessages().flows;
  const locale = useLocale();
  return (
    <ul className="grid gap-3" data-testid="flow-list">
      {flows.map((f) => (
        <li key={f.id} className="rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Workflow className="size-4" />
              </div>
              <div className="min-w-0">
                <Link href={`/flows/${f.id}`} className="font-medium hover:text-primary">
                  {f.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {showProject && f.project && <>{f.project.name} · </>}
                  {plural(t.steps, f.steps.length)}
                  {f.last_run && (
                    <>
                      {" · "}
                      {fmt(t.lastRun, { number: f.last_run.run_number })}, {formatDate(f.last_run.created_at, locale)}
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <FlowStatusPill status={f.last_run?.status ?? null} />
              {f.last_run && (
                <Link href={`/flow-runs/${f.last_run.id}`} className="text-xs font-medium text-primary hover:underline">
                  {t.viewLastRun}
                </Link>
              )}
            </div>
          </div>
          <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            {f.steps.map((s, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 && <ArrowRight className="size-3 text-muted-foreground" aria-hidden />}
                <span className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1">
                  <span className="flex size-4 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="max-w-48 truncate">{s.name}</span>
                  {s.login_label && (
                    <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                      <KeyRound className="size-3" />
                      {s.login_label}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}
