import { FlaskRound, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marks seeded or illustrative content so it is never mistaken for real execution data. */
export function DemoBadge({ className, label = "Demo data" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800 uppercase",
        className,
      )}
    >
      <FlaskRound className="size-3" /> {label}
    </span>
  );
}

export function DemoBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Info className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
