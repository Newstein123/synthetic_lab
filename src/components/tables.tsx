import Link from "next/link";
import { RunStatusBadge } from "@/components/badges";
import { DemoBadge, ProviderBadge } from "@/components/demo";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";
import { formatDate, formatRelative } from "@/lib/format";
import type { listExperiments } from "@/lib/repo/experiments";
import type { listReports } from "@/lib/repo/reports";
import type { listRuns } from "@/lib/repo/runs";

export async function ExperimentTable({
  experiments,
  showProject = true,
}: {
  experiments: Awaited<ReturnType<typeof listExperiments>>;
  showProject?: boolean;
}) {
  const messages = await getMessages();
  const t = messages.shell.tables;
  const types = messages.domain.experimentType;
  const locale = await getLocale();
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.experiment}</TableHead>
            {showProject && <TableHead>{t.project}</TableHead>}
            <TableHead>{t.type}</TableHead>
            <TableHead className="text-right">{t.questions}</TableHead>
            <TableHead className="text-right">{t.participants}</TableHead>
            <TableHead>{t.runs}</TableHead>
            <TableHead>{t.created}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {experiments.map((e) => {
            const runs = e.simulation_runs ?? [];
            const latest = [...runs].sort((a, b) => b.run_number - a.run_number)[0];
            return (
              <TableRow key={e.id}>
                <TableCell className="min-w-56 whitespace-normal">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`/experiments/${e.id}`} className="font-medium hover:text-primary">
                      {e.name}
                    </Link>
                    {e.is_demo && <DemoBadge />}
                  </div>
                </TableCell>
                {showProject && <TableCell className="text-muted-foreground">{e.projects?.name}</TableCell>}
                <TableCell className="whitespace-normal text-muted-foreground">{types[e.type as keyof typeof types]?.label ?? e.type}</TableCell>
                <TableCell className="text-right tabular-nums">{e.experiment_questions?.[0]?.count ?? 0}</TableCell>
                <TableCell className="text-right tabular-nums">{e.experiment_participants?.[0]?.count ?? 0}</TableCell>
                <TableCell>
                  {latest ? (
                    <span className="flex items-center gap-2">
                      <RunStatusBadge status={latest.status} />
                      <span className="text-xs text-muted-foreground">{fmt(t.runsTotal, { count: runs.length })}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">{t.draft}</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{formatRelative(e.created_at, locale)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export async function RunTable({ runs, showProject = true }: { runs: Awaited<ReturnType<typeof listRuns>>; showProject?: boolean }) {
  const t = (await getMessages()).shell.tables;
  const locale = await getLocale();
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.run}</TableHead>
            {showProject && <TableHead>{t.project}</TableHead>}
            <TableHead>{t.status}</TableHead>
            <TableHead className="text-right">{t.responses}</TableHead>
            <TableHead>{t.model}</TableHead>
            <TableHead>{t.started}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="min-w-56 whitespace-normal">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/runs/${r.id}`} className="font-medium hover:text-primary">
                    {r.research_experiments?.name ?? t.experimentFallback} · #{r.run_number}
                  </Link>
                  <ProviderBadge provider={r.provider} />
                </div>
              </TableCell>
              {showProject && <TableCell className="text-muted-foreground">{r.projects?.name}</TableCell>}
              <TableCell>
                <RunStatusBadge status={r.status} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {r.progress_done}/{r.progress_total}
                {r.progress_failed > 0 && <span className="text-destructive"> {fmt(t.failedCount, { count: r.progress_failed })}</span>}
              </TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">{r.model}</TableCell>
              <TableCell className="text-muted-foreground">{formatDate(r.started_at ?? r.created_at, locale)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export async function ReportList({ reports }: { reports: Awaited<ReturnType<typeof listReports>> }) {
  const t = (await getMessages()).shell.tables;
  const locale = await getLocale();
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.report}</TableHead>
            <TableHead>{t.project}</TableHead>
            <TableHead>{t.generatedBy}</TableHead>
            <TableHead>{t.updated}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {reports.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="min-w-56 whitespace-normal">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/reports/${r.id}`} className="font-medium hover:text-primary">
                    {r.title}
                  </Link>
                  <ProviderBadge provider={r.generated_by === "ai" ? null : r.generated_by} />
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{r.projects?.name}</TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">{r.model ?? r.generated_by}</TableCell>
              <TableCell className="text-muted-foreground">{formatRelative(r.updated_at, locale)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
