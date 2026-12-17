import { Sparkles } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-[oklch(0.25_0.06_268)] p-10 text-white lg:flex">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-5" /> SyntheticLab
        </div>
        <div className="max-w-md space-y-4">
          <h2 className="text-3xl leading-tight font-semibold">
            Understand your potential customers before you build.
          </h2>
          <p className="text-white/70">
            Generate synthetic customer profiles, run research experiments with Gemini, and turn evidence-linked findings
            into a real-world validation plan.
          </p>
        </div>
        <p className="text-xs text-white/50">
          Synthetic participants are AI simulations. Findings are hypotheses to validate, not customer evidence.
        </p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
