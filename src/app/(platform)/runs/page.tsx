import Link from "next/link";
import { connection } from "next/server";
import { PlayCircle } from "lucide-react";
import { RunStatusBadge } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDuration, pct } from "@/lib/format";
import { listRuns } from "@/lib/repo/runs";

export const metadata = { title: "Test Runs" };

export default async function RunsPage() {
  await connection();
  const runs = await listRuns();
  return (
    <>
      <PageHeader
        title="Test Runs"
        description="Every AI browser simulation with its live status, evidence and analysis. Start new runs from a test scenario."
        actions={
          <Link href="/scenarios" className={buttonVariants()}>
            <PlayCircle /> Start from a scenario
          </Link>
        }
      />
      {runs.length === 0 ? (
        <EmptyState icon={PlayCircle} title="No test runs yet" description="Open a scenario and click Start test run." />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Users</TableHead>
                <TableHead className="text-right">Tasks completed</TableHead>
                <TableHead className="text-right">Success</TableHead>
                <TableHead className="text-right">Findings</TableHead>
                <TableHead className="text-right">Duration</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/runs/${r.id}`} className="font-medium hover:text-primary">
                      {r.scenario?.name ?? "Deleted scenario"}
                    </Link>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {formatDate(r.started_at ?? r.created_at)}
                      {r.is_demo ? <DemoBadge /> : <span className="font-medium text-foreground">Live</span>}
                    </div>
                  </TableCell>
                  <TableCell>{r.project?.name}</TableCell>
                  <TableCell>
                    <RunStatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.session_count}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.metrics ? `${r.metrics.tasks_completed}/${r.metrics.tasks_total}` : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(r.metrics?.success_rate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.finding_count}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatDuration(r.metrics?.duration_ms)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
