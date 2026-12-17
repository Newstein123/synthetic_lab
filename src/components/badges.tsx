import { Bot, CheckCircle2, CircleDashed, Loader2, Sparkles, XCircle, Ban } from "lucide-react";
import { DECISION_STATUS_LABELS, FINDING_TYPE_LABELS, type FindingType } from "@/lib/domain";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

export function RunStatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; label: string; icon: React.ReactNode }> = {
    queued: { cls: "bg-slate-100 text-slate-700", label: "Queued", icon: <CircleDashed className="size-3" /> },
    running: { cls: "bg-indigo-100 text-indigo-700", label: "Simulating", icon: <Loader2 className="size-3 animate-spin" /> },
    analyzing: { cls: "bg-sky-100 text-sky-700", label: "Analysing", icon: <Loader2 className="size-3 animate-spin" /> },
    completed: { cls: "bg-emerald-100 text-emerald-700", label: "Completed", icon: <CheckCircle2 className="size-3" /> },
    failed: { cls: "bg-red-100 text-red-700", label: "Failed", icon: <XCircle className="size-3" /> },
    cancelled: { cls: "bg-slate-200 text-slate-700", label: "Cancelled", icon: <Ban className="size-3" /> },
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

export const IMPORTANCE_STYLES: Record<string, { cls: string; dot: string }> = {
  high: { cls: "bg-rose-100 text-rose-700", dot: "bg-rose-500" },
  medium: { cls: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  low: { cls: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
};

export function ImportanceBadge({ level, label }: { level: string; label?: string }) {
  const s = IMPORTANCE_STYLES[level] ?? IMPORTANCE_STYLES.low;
  return (
    <span className={cn(pill, s.cls, "capitalize")}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {label ?? level}
    </span>
  );
}

export function FindingTypeBadge({ type }: { type: string }) {
  const tone =
    type === "contradiction" || type === "objection"
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : type === "opportunity"
        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
        : type === "gap" || type === "data_quality"
          ? "bg-slate-50 text-slate-600 ring-slate-200"
          : "bg-indigo-50 text-indigo-700 ring-indigo-200";
  return <span className={cn(pill, "ring-1", tone)}>{FINDING_TYPE_LABELS[type as FindingType] ?? type}</span>;
}

export function DecisionStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    not_started: "bg-slate-100 text-slate-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-emerald-100 text-emerald-700",
  };
  return (
    <span className={cn(pill, map[status] ?? map.not_started)}>
      {DECISION_STATUS_LABELS[status as keyof typeof DECISION_STATUS_LABELS] ?? status}
    </span>
  );
}

/** Separates what synthetic participants said from what the AI or a rule concluded. */
export function LayerTag({ kind }: { kind: "observation" | "interpretation" | "recommendation" | "rule" }) {
  const map = {
    observation: { cls: "bg-slate-900 text-white", label: "Observation" },
    interpretation: { cls: "bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200", label: "AI interpretation" },
    recommendation: { cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200", label: "Recommendation" },
    rule: { cls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200", label: "Automated check" },
  };
  return <span className={cn(pill, "text-[11px]", map[kind].cls)}>{map[kind].label}</span>;
}

/** Every AI-generated persona and response is labelled as synthetic. */
export function SyntheticBadge({ className }: { className?: string }) {
  return (
    <span className={cn(pill, "bg-indigo-50 text-[11px] text-indigo-700 ring-1 ring-indigo-200", className)}>
      <Bot className="size-3" /> Synthetic
    </span>
  );
}

export function SourceBadge({ source }: { source: string }) {
  if (source === "ai")
    return (
      <span className={cn(pill, "bg-violet-50 text-[11px] text-violet-700")}>
        <Sparkles className="size-3" /> AI-generated
      </span>
    );
  if (source === "manual") return <span className={cn(pill, "bg-slate-100 text-[11px] text-slate-600")}>Manual</span>;
  return null;
}
