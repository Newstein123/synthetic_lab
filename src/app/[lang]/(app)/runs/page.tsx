import type { Metadata } from "next";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { RunTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { getMessages } from "@/i18n/server";
import { listRuns } from "@/lib/repo/runs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).runs.listTitle };
}

export default async function RunsPage({ searchParams }: PageProps<"/[lang]/runs">) {
  const { db } = await requireSession();
  const t = (await getMessages()).runs;
  const projectId = (await searchParams).project;
  const runs = await listRuns(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader title={t.listTitle} description={t.listDescription} />
      {runs.length ? (
        <RunTable runs={runs} />
      ) : (
        <EmptyState
          icon={PlayCircle}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={<Link href="/experiments" className={buttonVariants()}>{t.goToExperiments}</Link>}
        />
      )}
    </>
  );
}
