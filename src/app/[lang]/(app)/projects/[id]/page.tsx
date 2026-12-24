import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, FileText, FlaskConical, PlayCircle, Plus, Users } from "lucide-react";
import { DemoBadge, DemoBanner } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { ProjectActions } from "@/components/projects/project-actions";
import { TestTargetCard } from "@/components/projects/test-target-card";
import { ExperimentTable, ReportList, RunTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmt } from "@/i18n/format";
import { getMessages } from "@/i18n/server";
import { config } from "@/lib/config";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import type { PRODUCT_STAGES, ResearchLanguage } from "@/lib/domain";
import { listExperiments } from "@/lib/repo/experiments";
import { getProject, projectCounts } from "@/lib/repo/projects";
import { listReports } from "@/lib/repo/reports";
import { listRuns } from "@/lib/repo/runs";
import { getTestSession } from "@/lib/repo/test-sessions";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).projects.detail.metaTitle };
}

export default async function ProjectPage({ params }: PageProps<"/[lang]/projects/[id]">) {
  const { id } = await params;
  const messages = await getMessages();
  const t = messages.projects.detail;
  const { db } = await requireSession();
  const [project, counts, experiments, runs, reports, testSession] = await Promise.all([
    orNotFound(getProject(db, id)),
    projectCounts(db, id),
    listExperiments(db, { projectId: id }),
    listRuns(db, { projectId: id, limit: 5 }),
    listReports(db, { projectId: id, limit: 5 }),
    getTestSession(db, id),
  ]);

  const steps = [
    { label: t.steps.personas, count: counts.personas, href: `/synthetic-users?project=${id}`, icon: Users, cta: t.steps.personasCta },
    { label: t.steps.experiments, count: counts.experiments, href: `/experiments/new?project=${id}`, icon: FlaskConical, cta: t.steps.experimentsCta },
    { label: t.steps.runs, count: counts.runs, href: `/runs?project=${id}`, icon: PlayCircle, cta: t.steps.runsCta },
    { label: t.steps.reports, count: counts.reports, href: `/reports?project=${id}`, icon: FileText, cta: t.steps.reportsCta },
    { label: t.steps.decisions, count: counts.decisions, href: `/decisions?project=${id}`, icon: ClipboardCheck, cta: t.steps.decisionsCta },
  ];
  const nextStep = steps.findIndex((s) => s.count === 0);

  return (
    <>
      <PageHeader
        title={project.name}
        badge={
          <>
            {project.is_demo && <DemoBadge />}
            {project.status === "archived" && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{messages.projects.archived}</span>
            )}
          </>
        }
        description={project.description}
        back={{ href: "/projects", label: messages.projects.title }}
        actions={<ProjectActions project={{ ...project, product_stage: project.product_stage as (typeof PRODUCT_STAGES)[number], research_language: project.research_language as ResearchLanguage }} />}
      />
      {project.is_demo && (
        <DemoBanner>
          {t.demoBanner.before}
          <strong>{t.demoBanner.not}</strong>
          {t.demoBanner.after}
        </DemoBanner>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((s, i) => (
          <Link key={s.label} href={s.href} className="group">
            <Card className={cn("h-full gap-2 p-4 transition-shadow group-hover:shadow-md", i === nextStep && "ring-2 ring-primary/40")}>
              <div className="flex items-center justify-between">
                <s.icon className="size-4 text-muted-foreground" />
                <span className="text-xl font-semibold tabular-nums">{s.count}</span>
              </div>
              <p className="text-sm font-medium">{s.label}</p>
              {i === nextStep && (
                <p className="flex items-center gap-1 text-xs text-primary">
                  {fmt(t.next, { cta: s.cta })} <ArrowRight className="size-3" />
                </p>
              )}
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
        <TestTargetCard projectId={project.id} target={project} session={testSession} egressIps={config.testerIpAddresses} />
        <Card>
          <CardHeader>
            <CardTitle>{t.researchContext}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              {[
                [t.industry, project.industry],
                [t.targetMarket, project.target_market],
                [t.targetAudience, project.target_audience],
                [t.problemStatement, project.problem_statement],
                [t.productStage, messages.domain.productStage[project.product_stage as (typeof PRODUCT_STAGES)[number]]],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                  <dd>{value || <span className="text-muted-foreground">{t.notProvided}</span>}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs font-medium text-muted-foreground">{t.researchObjectives}</dt>
                <dd>
                  {project.research_objectives.length ? (
                    <ul className="list-disc space-y-1 pl-4">
                      {project.research_objectives.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">{t.notProvided}</span>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{t.experiments}</h2>
              <Link href={`/experiments/new?project=${id}`} className={buttonVariants({ size: "sm" })}>
                <Plus /> {t.newExperiment}
              </Link>
            </div>
            {experiments.length ? (
              <ExperimentTable experiments={experiments} showProject={false} />
            ) : (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                {t.noExperiments}
              </p>
            )}
          </section>
          {runs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-semibold">{t.recentRuns}</h2>
              <RunTable runs={runs} showProject={false} />
            </section>
          )}
          {reports.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-semibold">{t.reports}</h2>
              <ReportList reports={reports} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
