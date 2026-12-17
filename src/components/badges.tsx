import { CheckCircle2, CircleDashed, Loader2, PauseCircle, ShieldAlert, XCircle } from "lucide-react";
import type { RunStatus, Severity, TaskOutcome } from "@/lib/db/types";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

export function RunStatusBadge({ status }: { status: RunStatus | string }) {
  const map: Record<string, { cls: string; label: string; icon: React.ReactNode }> = {
    queued: { cls: "bg-slate-100 text-slate-700", label: "Queued", icon: <CircleDashed className="size-3" /> },
    running: { cls: "bg-violet-100 text-violet-700", label: "Running", icon: <Loader2 className="size-3 animate-spin" /> },
    awaiting_approval: { cls: "bg-amber-100 text-amber-800", label: "Needs approval", icon: <ShieldAlert className="size-3" /> },
    analyzing: { cls: "bg-blue-100 text-blue-700", label: "Analyzing", icon: <Loader2 className="size-3 animate-spin" /> },
    completed: { cls: "bg-emerald-100 text-emerald-700", label: "Completed", icon: <CheckCircle2 className="size-3" /> },
    failed: { cls: "bg-red-100 text-red-700", label: "Failed", icon: <XCircle className="size-3" /> },
    stopped: { cls: "bg-slate-200 text-slate-700", label: "Stopped", icon: <PauseCircle className="size-3" /> },
    pending: { cls: "bg-slate-100 text-slate-600", label: "Pending", icon: <CircleDashed className="size-3" /> },
  };
  const m = map[status] ?? map.pending;
  return (
    <span className={cn(pill, m.cls)}>
      {m.icon}
      {m.label}
    </span>
  );
}

export const SEVERITY_STYLES: Record<Severity, { cls: string; dot: string; bar: string }> = {
  critical: { cls: "bg-red-100 text-red-700", dot: "bg-red-500", bar: "bg-red-500" },
  high: { cls: "bg-orange-100 text-orange-700", dot: "bg-orange-500", bar: "bg-orange-500" },
  medium: { cls: "bg-amber-100 text-amber-800", dot: "bg-amber-500", bar: "bg-amber-400" },
  low: { cls: "bg-sky-100 text-sky-700", dot: "bg-sky-500", bar: "bg-sky-400" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEVERITY_STYLES[severity];
  return (
    <span className={cn(pill, s.cls, "capitalize")}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {severity}
    </span>
  );
}

export function TaskOutcomeBadge({ status }: { status: TaskOutcome }) {
  const map: Record<TaskOutcome, { cls: string; label: string }> = {
    completed: { cls: "bg-emerald-100 text-emerald-700", label: "Completed" },
    failed: { cls: "bg-red-100 text-red-700", label: "Failed" },
    stopped: { cls: "bg-slate-200 text-slate-700", label: "Stopped" },
    not_started: { cls: "bg-slate-100 text-slate-500", label: "Not started" },
  };
  return <span className={cn(pill, map[status].cls)}>{map[status].label}</span>;
}

/** Distinguishes recorded evidence from AI-generated interpretation. */
export function SourceTag({ kind }: { kind: "observed" | "ai" | "rule" }) {
  const map = {
    observed: { cls: "bg-slate-900 text-white", label: "Observed" },
    ai: { cls: "bg-violet-100 text-violet-700 ring-1 ring-violet-200", label: "AI interpretation" },
    rule: { cls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200", label: "Automated rule" },
  };
  return <span className={cn(pill, "text-[11px]", map[kind].cls)}>{map[kind].label}</span>;
}
