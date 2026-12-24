"use client";

import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/utils";

const OUTCOME_CLASS: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-700",
  failed: "bg-rose-100 text-rose-700",
  gave_up: "bg-amber-100 text-amber-800",
  step_limit: "bg-amber-100 text-amber-800",
  cancelled: "bg-slate-200 text-slate-700",
  blocked: "bg-slate-200 text-slate-800",
};

/** Outcome of one usability task attempt. A Client Component so Server Components can render it too. */
export function TaskOutcomeBadge({ outcome }: { outcome: string | null }) {
  const labels: Record<string, string> = useMessages().runs.outcome;
  const cls = outcome ? OUTCOME_CLASS[outcome] : null;
  if (!outcome || !cls) return null;
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{labels[outcome]}</span>;
}
