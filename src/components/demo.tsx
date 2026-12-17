import { Bot, FlaskRound, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marks seeded or mock-provider content so it is never mistaken for real Gemini output. */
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

/** Badge for a run, finding or report based on where its AI output came from. */
export function ProviderBadge({ provider, className }: { provider: string | null | undefined; className?: string }) {
  if (provider === "demo") return <DemoBadge className={className} label="Demo data" />;
  if (provider === "mock") return <DemoBadge className={className} label="Mock AI" />;
  return null;
}

export function DemoBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:break-inside-avoid">
      <Info className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

/** Persistent reminder that results come from AI-generated participants. */
export function SyntheticNotice({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-950 print:break-inside-avoid",
        className,
      )}
    >
      <Bot className="mt-0.5 size-4 shrink-0 text-indigo-600" />
      <div>
        {children ?? (
          <>
            <strong className="font-semibold">Synthetic research, not verified customer evidence.</strong> These results
            come from AI-generated participants. Use them to decide what to validate with real customers, not as proof of
            demand or willingness to pay.
          </>
        )}
      </div>
    </div>
  );
}
