import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  ListChecks,
  PlayCircle,
  Plus,
  SearchCheck,
  Users,
} from "lucide-react";
import { RunStatusBadge, SeverityBadge } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelative, pct } from "@/lib/format";
import { getDashboardStats } from "@/lib/repo/runs";
import { getIntegrationStatus } from "@/lib/status";

const WORKFLOW = [
  { icon: FolderKanban, label: "Create project", href: "/projects/new" },
  { icon: Users, label: "Generate synthetic users", href: "/synthetic-users" },
  { icon: ListChecks, label: "Configure scenario", href: "/scenarios/new" },
  { icon: PlayCircle, label: "Run simulation", href: "/runs" },
  { icon: SearchCheck, label: "Review findings", href: "/reports" },
];

export default async function OverviewPage() {
  await connection();
  const [stats, status] = await Promise.all([getDashboardStats(), getIntegrationStatus()]);

  return (
    <>
      <PageHeader
        title="Overview"
        description="Your AI-powered product research team. Generate synthetic users, simulate real browser sessions and surface usability problems with evidence."
        actions={
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus /> New testing project
          </Link>
        }
      />

      {!status.liveRunsAvailable && (
        <div className="mb-6 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <strong>Demo mode.</strong>{" "}
            {!status.gemini.configured && "GEMINI_API_KEY is not set. "}
            {!status.playwright.available && `${status.playwright.detail}. `}
            Live browser simulations are disabled; seeded InvoicePro data is labeled as demo data.
          </span>
          <Link href="/settings" className="shrink-0 font-medium underline underline-offset-2">
            View setup
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Projects" value={stats.projects} icon={FolderKanban} />
        <StatCard label="Synthetic users" value={stats.syntheticUsers} icon={Users} tone="primary" />
        <StatCard
          label="Tests executed"
          value={stats.testsExecuted}
          icon={PlayCircle}
          tone="success"
          hint={stats.demoRuns ? `Live runs only · ${stats.demoRuns} demo run excluded` : "Live runs only"}
        />
        <StatCard
          label="Tasks completed"
          value={stats.tasksCompleted}
          icon={CheckCircle2}
          tone="success"
          hint={
            stats.tasksAttempted
              ? `${pct(stats.tasksCompleted / stats.tasksAttempted)} of ${stats.tasksAttempted} attempted (live)`
              : `No live tasks yet${stats.demoTasksCompleted ? ` · ${stats.demoTasksCompleted} in demo data` : ""}`
          }
        />
      </div>

      <Card className="mt-6">
        <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {WORKFLOW.map((step, i) => (
            <div key={step.label} className="flex flex-1 items-center gap-3">
              <Link
                href={step.href}
                className="flex flex-1 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
                  {i + 1}
                </div>
                <span className="text-sm font-medium">{step.label}</span>
              </Link>
              {i < WORKFLOW.length - 1 && (
                <ArrowRight className="hidden size-4 shrink-0 text-muted-foreground lg:block" />
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent test runs</CardTitle>
            <Link href="/runs" className="text-sm text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {stats.recentRuns.length === 0 ? (
              <EmptyState icon={PlayCircle} title="No runs yet" description="Start a run from a test scenario." />
            ) : (
              <div className="divide-y">
                {stats.recentRuns.map((run) => (
                  <Link
                    key={run.id}
                    href={`/runs/${run.id}`}
                    className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-3 hover:bg-muted/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{run.project?.name ?? "Project"}</span>
                        {run.is_demo && <DemoBadge />}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatRelative(run.created_at)}
                        {run.metrics && ` · ${run.metrics.tasks_completed}/${run.metrics.tasks_total} tasks completed`}
                      </div>
                    </div>
                    <RunStatusBadge status={run.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent usability findings</CardTitle>
            <Link href="/reports" className="text-sm text-primary hover:underline">
              Reports
            </Link>
          </CardHeader>
          <CardContent>
            {stats.recentFindings.length === 0 ? (
              <EmptyState icon={SearchCheck} title="No findings yet" description="Findings appear after a run is analyzed." />
            ) : (
              <ul className="space-y-3">
                {stats.recentFindings.map((f) => (
                  <li key={f.id}>
                    <Link href={`/runs/${f.run_id}?tab=findings`} className="group block space-y-1">
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={f.severity} />
                        {f.run?.is_demo && <DemoBadge />}
                      </div>
                      <p className="text-sm leading-snug font-medium group-hover:text-primary">{f.title}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
