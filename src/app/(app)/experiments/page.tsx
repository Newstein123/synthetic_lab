import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ExperimentTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listExperiments } from "@/lib/repo/experiments";

export const metadata: Metadata = { title: "Research Experiments" };

export default async function ExperimentsPage({ searchParams }: PageProps<"/experiments">) {
  const { db } = await requireSession();
  const projectId = (await searchParams).project;
  const experiments = await listExperiments(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader
        title="Research Experiments"
        description="Design studies, choose synthetic participants and run AI simulations."
        actions={
          <Link href={projectId ? `/experiments/new?project=${projectId}` : "/experiments/new"} className={buttonVariants()}>
            <Plus /> New experiment
          </Link>
        }
      />
      {experiments.length ? (
        <ExperimentTable experiments={experiments} />
      ) : (
        <EmptyState
          icon={FlaskConical}
          title="No experiments yet"
          description="Pick an experiment type such as problem discovery or pricing exploration, then write or generate research questions."
          action={
            <Link href="/experiments/new" className={buttonVariants()}>
              <Plus /> New experiment
            </Link>
          }
        />
      )}
    </>
  );
}
