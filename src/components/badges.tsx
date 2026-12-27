"use client";

import { Bot, CheckCircle2, CircleDashed, Loader2, Sparkles, XCircle, Ban } from "lucide-react";
import { useLocale, useMessages } from "@/i18n/client";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

export function RunStatusBadge({ status }: { status: string }) {
  const t = useMessages().shell.runStatus;
  const map: Record<string, { cls: string; label: string; icon: React.ReactNode }> = {
    waiting: { cls: "bg-slate-100 text-slate-600", label: t.waiting, icon: <CircleDashed className="size-3" /> },
    queued: { cls: "bg-slate-100 text-slate-700", label: t.queued, icon: <CircleDashed className="size-3" /> },
    running: { cls: "bg-indigo-100 text-indigo-700", label: t.running, icon: <Loader2 className="size-3 animate-spin" /> },
    analyzing: { cls: "bg-sky-100 text-sky-700", label: t.analyzing, icon: <Loader2 className="size-3 animate-spin" /> },
    completed: { cls: "bg-emerald-100 text-emerald-700", label: t.completed, icon: <CheckCircle2 className="size-3" /> },
    failed: { cls: "bg-red-100 text-red-700", label: t.failed, icon: <XCircle className="size-3" /> },
    cancelled: { cls: "bg-slate-200 text-slate-700", label: t.cancelled, icon: <Ban className="size-3" /> },
    pending: { cls: "bg-slate-100 text-slate-600", label: t.pending, icon: <CircleDashed className="size-3" /> },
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
  const levels = useMessages().domain.level;
  const locale = useLocale();
  const s = IMPORTANCE_STYLES[level] ?? IMPORTANCE_STYLES.low;
  // English shows the raw level (capitalised by CSS); other languages use the translated label.
  const fallback = locale === "en" ? level : (levels[level as keyof typeof levels] ?? level);
  return (
    <span className={cn(pill, s.cls, "capitalize")}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {label ?? fallback}
    </span>
  );
}

export function FindingTypeBadge({ type }: { type: string }) {
  const labels = useMessages().domain.findingType;
  const tone =
    type === "contradiction" || type === "objection"
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : type === "opportunity"
        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
        : type === "gap" || type === "data_quality"
          ? "bg-slate-50 text-slate-600 ring-slate-200"
          : "bg-indigo-50 text-indigo-700 ring-indigo-200";
  return <span className={cn(pill, "ring-1", tone)}>{labels[type as keyof typeof labels] ?? type}</span>;
}

export function DecisionStatusBadge({ status }: { status: string }) {
  const labels = useMessages().domain.decisionStatus;
  const map: Record<string, string> = {
    not_started: "bg-slate-100 text-slate-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-emerald-100 text-emerald-700",
  };
  return (
    <span className={cn(pill, map[status] ?? map.not_started)}>
      {labels[status as keyof typeof labels] ?? status}
    </span>
  );
}

/** Separates what synthetic participants said from what the AI or a rule concluded. */
export function LayerTag({ kind }: { kind: "observation" | "interpretation" | "recommendation" | "rule" }) {
  const t = useMessages().shell.layer;
  const map = {
    observation: { cls: "bg-slate-900 text-white", label: t.observation },
    interpretation: { cls: "bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200", label: t.interpretation },
    recommendation: { cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200", label: t.recommendation },
    rule: { cls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200", label: t.rule },
  };
  return <span className={cn(pill, "text-[11px]", map[kind].cls)}>{map[kind].label}</span>;
}

/** Every AI-generated persona and response is labelled as synthetic. */
export function SyntheticBadge({ className }: { className?: string }) {
  const t = useMessages().shell;
  return (
    <span className={cn(pill, "bg-indigo-50 text-[11px] text-indigo-700 ring-1 ring-indigo-200", className)}>
      <Bot className="size-3" /> {t.synthetic}
    </span>
  );
}

export function SourceBadge({ source }: { source: string }) {
  const t = useMessages().shell;
  if (source === "ai")
    return (
      <span className={cn(pill, "bg-violet-50 text-[11px] text-violet-700")}>
        <Sparkles className="size-3" /> {t.aiGenerated}
      </span>
    );
  if (source === "manual") return <span className={cn(pill, "bg-slate-100 text-[11px] text-slate-600")}>{t.manual}</span>;
  return null;
}
