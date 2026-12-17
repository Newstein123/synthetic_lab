import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  FlaskConical,
  FolderKanban,
  PlayCircle,
  Plus,
  Users,
} from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadDemoButton } from "@/components/load-demo-button";
import { requireSession } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { getDashboard } from "@/lib/repo/dashboard";

const ACTIVITY_ICONS = {
  project: FolderKanban,
  persona: Users,
  experiment: FlaskConical,
  run: PlayCircle,
  report: FileText,
  decision: ClipboardCheck,
};

export default async function OverviewPage() {
  const { db } = await requireSession();
  const { stats, reports, activity } = await getDashboard(db);
  const empty = stats.projects === 0;

  return (
    <>
      <PageHeader
        title="Overview"
        description="Explore product assumptions with synthetic customers, then decide what to validate with real ones."
        actions={
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus /> New research project
          </Link>
        }
      />

      {empty ? (
        <EmptyState
          icon={FolderKanban}
          title="Start your first research project"
          description="Describe your product and target market. Then generate synthetic customers and run research experiments."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus /> Create project
              </Link>
              <LoadDemoButton variant="outline" />
            </div>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Active projects" value={stats.projects} icon={FolderKanban} />
            <StatCard label="Synthetic users" value={stats.personas} icon={Users} tone="neutral" />
            <StatCard label="Research experiments" value={stats.experiments} icon={FlaskConical} tone="neutral" />
            <StatCard label="Completed simulations" value={stats.completedRuns} icon={PlayCircle} tone="success" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent research reports</CardTitle>
                <Link href="/reports" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  All reports <ArrowRight />
                </Link>
              </CardHeader>
              <CardContent>
                {reports.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Reports appear here after a simulation finishes.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {reports.map((r) => (
                      <li key={r.id}>
                        <Link href={`/reports/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-primary">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{r.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.projects?.name} · {formatRelative(r.updated_at)}
                            </p>
                          </div>
                          {r.is_demo && <DemoBadge />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent activity</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {activity.map((a) => {
                    const Icon = ACTIVITY_ICONS[a.kind];
                    return (
                      <li key={`${a.kind}-${a.id}`}>
                        <Link href={a.href} className="flex items-start gap-3 hover:text-primary">
                          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                            <Icon className="size-3.5" />
                          </div>
                          <div className="min-w-0 text-sm">
                            <p className="truncate font-medium">{a.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {a.detail} · {formatRelative(a.at)}
                              {a.isDemo && " · demo"}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
