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
import type { Locale } from "@/i18n/config";
import type { Messages } from "@/i18n/messages";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";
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

type Activity = Awaited<ReturnType<typeof getDashboard>>["activity"][number];

/** The dashboard query builds English activity labels; map the known ones to the UI language. */
function activityText(a: Activity, m: Messages, locale: Locale) {
  if (locale === "en") return { title: a.title, detail: a.detail };
  const t = m.overview.activity;
  const details: Record<string, string> = {
    "Project created": t.projectCreated,
    "Synthetic user generated or edited": t.personaGenerated,
    "Synthetic user saved": t.personaSaved,
    "Experiment created": t.experimentCreated,
    "Report generated": t.reportGenerated,
  };
  let detail = details[a.detail] ?? a.detail;
  let title = a.title;
  if (a.kind === "run") {
    const status = a.detail.replace(/^Simulation /, "");
    detail = fmt(t.simulation, { status: m.shell.runStatus[status as keyof typeof m.shell.runStatus] ?? status });
    const match = /^(.*) · run #(\d+)$/.exec(a.title);
    if (match) {
      const experiment = match[1] === "Experiment" ? m.shell.tables.experimentFallback : match[1];
      title = fmt(t.run, { experiment, number: match[2] });
    }
  } else if (a.kind === "decision") {
    const status = a.detail.replace(/^Decision /, "").replace(" ", "_");
    detail = fmt(t.decision, { status: m.domain.decisionStatus[status as keyof typeof m.domain.decisionStatus] ?? status });
  }
  return { title, detail };
}

export default async function OverviewPage() {
  const messages = await getMessages();
  const t = messages.overview;
  const locale = await getLocale();
  const { db } = await requireSession();
  const { stats, reports, activity } = await getDashboard(db);
  const empty = stats.projects === 0;

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus /> {t.newProject}
          </Link>
        }
      />

      {empty ? (
        <EmptyState
          icon={FolderKanban}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus /> {t.createProject}
              </Link>
              <LoadDemoButton variant="outline" />
            </div>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t.stats.projects} value={stats.projects} icon={FolderKanban} />
            <StatCard label={t.stats.personas} value={stats.personas} icon={Users} tone="neutral" />
            <StatCard label={t.stats.experiments} value={stats.experiments} icon={FlaskConical} tone="neutral" />
            <StatCard label={t.stats.completedRuns} value={stats.completedRuns} icon={PlayCircle} tone="success" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{t.recentReports}</CardTitle>
                <Link href="/reports" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  {t.allReports} <ArrowRight />
                </Link>
              </CardHeader>
              <CardContent>
                {reports.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {t.noReports}
                  </p>
                ) : (
                  <ul className="divide-y">
                    {reports.map((r) => (
                      <li key={r.id}>
                        <Link href={`/reports/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-primary">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{r.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.projects?.name} · {formatRelative(r.updated_at, locale)}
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
                <CardTitle>{t.recentActivity}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {activity.map((a) => {
                    const Icon = ACTIVITY_ICONS[a.kind];
                    const text = activityText(a, messages, locale);
                    return (
                      <li key={`${a.kind}-${a.id}`}>
                        <Link href={a.href} className="flex items-start gap-3 hover:text-primary">
                          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                            <Icon className="size-3.5" />
                          </div>
                          <div className="min-w-0 text-sm">
                            <p className="truncate font-medium">{text.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {text.detail} · {formatRelative(a.at, locale)}
                              {a.isDemo && ` · ${t.demo}`}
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
