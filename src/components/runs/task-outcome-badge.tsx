import { cn } from "@/lib/utils";

const OUTCOME: Record<string, { label: string; cls: string }> = {
  completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-700" },
  failed: { label: "Failed", cls: "bg-rose-100 text-rose-700" },
  gave_up: { label: "Gave up", cls: "bg-amber-100 text-amber-800" },
  step_limit: { label: "Step limit", cls: "bg-amber-100 text-amber-800" },
  cancelled: { label: "Cancelled", cls: "bg-slate-200 text-slate-700" },
};

/** Outcome of one usability task attempt. Server-safe. */
export function TaskOutcomeBadge({ outcome }: { outcome: string | null }) {
  const o = outcome ? OUTCOME[outcome] : null;
  if (!o) return null;
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", o.cls)}>{o.label}</span>;
}

