import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ExperimentTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listExperiments } from "@/lib/repo/experiments";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).experiments.metaTitle };
}

export default async function ExperimentsPage({ searchParams }: PageProps<"/[lang]/experiments">) {
  const { db } = await requireSession();
  const t = (await getMessages()).experiments;
  const projectId = (await searchParams).project;
  const experiments = await listExperiments(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Link href={projectId ? `/experiments/new?project=${projectId}` : "/experiments/new"} className={buttonVariants()}>
            <Plus /> {t.newExperiment}
          </Link>
        }
      />
      {experiments.length ? (
        <ExperimentTable experiments={experiments} />
      ) : (
        <EmptyState
          icon={FlaskConical}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={
            <Link href="/experiments/new" className={buttonVariants()}>
              <Plus /> {t.newExperiment}
            </Link>
          }
        />
      )}
    </>
  );
}
