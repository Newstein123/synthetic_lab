import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, KeyRound, Pencil } from "lucide-react";
import { DeleteButton } from "@/components/delete-button";
import { FlowBuilder } from "@/components/flows/flow-builder";
import { RunFlowButton } from "@/components/flows/run-flow-button";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { formatDate } from "@/lib/format";
import { flowTestOptions, getFlow } from "@/lib/repo/flows";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).flows.title };
}

export default async function FlowPage({ params, searchParams }: PageProps<"/[lang]/flows/[id]">) {
  const { id } = await params;
  const editing = (await searchParams).edit === "1";
  const { db } = await requireSession();
  const t = (await getMessages()).flows;
  const locale = await getLocale();
  const { flow, steps, runs } = await orNotFound(getFlow(db, id));
  const project = flow.projects!;
  const running = runs.some((r) => r.status === "running");

  if (editing) {
    const tests = await flowTestOptions(db, project.id);
    return (
      <>
        <PageHeader title={t.builder.editTitle} back={{ href: `/flows/${id}`, label: flow.name }} />
        <FlowBuilder
          projectId={project.id}
          tests={tests}
          initial={{ id, name: flow.name, stop_on_failure: flow.stop_on_failure, experiment_ids: steps.map((s) => s.experiment_id) }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={flow.name}
        description={t.detail.costHint}
        back={{ href: `/projects/${project.id}`, label: project.name }}
        actions={
          <>
            <RunFlowButton flowId={id} disabled={running || !steps.length} />
            <Link href={`/flows/${id}?edit=1`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> {t.detail.edit}
            </Link>
            <DeleteButton url={`/api/flows/${id}`} title={t.detail.delete} description={t.detail.deleteConfirm} redirectTo={`/projects/${project.id}`} />
          </>
        }
      />

      <ol className="mb-6 flex flex-col gap-2 lg:flex-row lg:items-stretch">
        {steps.map((s, i) => (
          <li key={s.position} className="flex flex-col gap-2 lg:flex-1 lg:flex-row lg:items-center">
            <Card className="h-full flex-1 gap-1.5 p-4">
              <p className="text-xs font-medium text-muted-foreground">{fmt(t.builder.step, { n: i + 1 })}</p>
              <Link href={`/experiments/${s.experiment_id}`} className="font-medium hover:text-primary">
                {s.name}
              </Link>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <KeyRound className="size-3" /> {s.login_label ? fmt(t.builder.login, { label: s.login_label }) : t.builder.loginNone}
              </p>
            </Card>
            {i < steps.length - 1 && <ArrowRight aria-hidden className="mx-auto size-4 shrink-0 rotate-90 text-muted-foreground lg:rotate-0" />}
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle>{t.detail.runsTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          {runs.length ? (
            <ul className="divide-y text-sm">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/flow-runs/${r.id}`} className="font-medium hover:text-primary">
                    {fmt(t.detail.runLabel, { number: r.run_number })}
                  </Link>
                  <span className="text-muted-foreground">
                    {t.status[r.status as keyof typeof t.status] ?? r.status} · {fmt(t.detail.started, { date: formatDate(r.created_at, locale) })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t.detail.noRuns}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
