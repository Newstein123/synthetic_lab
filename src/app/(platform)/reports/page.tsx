import Link from "next/link";
import { connection } from "next/server";
import { FileText } from "lucide-react";
import { SEVERITY_STYLES } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatDate, pct } from "@/lib/format";
import { listRuns } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  await connection();
  const [runs, findings] = await Promise.all([listRuns(), (await db()).list("findings")]);
  const reported = runs.filter((r) => r.report || r.finding_count > 0);
  return (
    <>
      <PageHeader
        title="Usability Reports"
        description="Evidence-based reports generated from completed runs. Each finding links observed browser evidence to an AI interpretation and a recommendation."
      />
      {reported.length === 0 ? (
        <EmptyState icon={FileText} title="No reports yet" description="Reports are generated automatically when a run completes." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reported.map((r) => {
            const fs = findings.filter((f) => f.run_id === r.id);
            return (
              <Link key={r.id} href={`/reports/${r.id}`} className="group">
                <Card className="h-full gap-3 p-5 transition-shadow group-hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-primary">{r.project?.name}</p>
                      <h3 className="font-semibold group-hover:text-primary">{r.scenario?.name}</h3>
                      <p className="text-xs text-muted-foreground">{formatDate(r.finished_at ?? r.created_at)}</p>
                    </div>
                    {r.is_demo && <DemoBadge />}
                  </div>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{r.report?.executive_summary ?? "Summary pending"}</p>
                  <div className="mt-auto flex items-center gap-3 border-t pt-3 text-xs">
                    <span className="font-medium tabular-nums">{pct(r.metrics?.success_rate)} success</span>
                    <span className="flex items-center gap-2">
                      {(["critical", "high", "medium", "low"] as const).map((s) => {
                        const n = fs.filter((f) => f.severity === s).length;
                        return n ? (
                          <span key={s} className="flex items-center gap-1 capitalize">
                            <span className={cn("size-2 rounded-full", SEVERITY_STYLES[s].dot)} /> {n} {s}
                          </span>
                        ) : null;
                      })}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
