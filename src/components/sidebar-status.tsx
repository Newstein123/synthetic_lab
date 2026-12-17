import { connection } from "next/server";
import { getIntegrationStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

export async function SidebarStatus() {
  await connection();
  const status = await getIntegrationStatus();
  const rows = [
    {
      label: "Gemini",
      ok: status.gemini.configured,
      value: status.gemini.configured ? "Connected" : "Not configured",
    },
    {
      label: "Browser",
      ok: status.playwright.available,
      value: status.playwright.available ? "Ready" : "Unavailable",
    },
  ];
  return (
    <div className="space-y-2 text-xs">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between">
          <span className="text-sidebar-foreground/60">{r.label}</span>
          <span className="flex items-center gap-1.5 text-sidebar-foreground">
            <span className={cn("size-1.5 rounded-full", r.ok ? "bg-emerald-400" : "bg-amber-400")} />
            {r.value}
          </span>
        </div>
      ))}
      {!status.liveRunsAvailable && (
        <div className="rounded-md bg-amber-400/10 px-2 py-1.5 text-[11px] text-amber-200">
          Demo mode — live runs disabled
        </div>
      )}
    </div>
  );
}
