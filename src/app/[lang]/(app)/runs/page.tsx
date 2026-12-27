import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlayCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { RunTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { getMessages } from "@/i18n/server";
import { listRunsPage, RUNS_PAGE_SIZE } from "@/lib/repo/runs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).runs.listTitle };
}

export default async function RunsPage({ searchParams }: PageProps<"/[lang]/runs">) {
  const { db } = await requireSession();
  const t = (await getMessages()).runs;
  const params = await searchParams;
  const projectId = typeof params.project === "string" ? params.project : undefined;
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const { runs, total } = await listRunsPage(db, { projectId, page });
  if (!runs.length && page > 1) {
    const last = Math.ceil(total / RUNS_PAGE_SIZE);
    const query = new URLSearchParams({ ...(projectId && { project: projectId }), ...(last > 1 && { page: String(last) }) });
    redirect(query.size ? `/runs?${query}` : "/runs");
  }
  return (
    <>
      <PageHeader title={t.listTitle} description={t.listDescription} />
      {runs.length ? (
        <>
          <RunTable runs={runs} />
          <Pagination page={page} pageSize={RUNS_PAGE_SIZE} total={total} path="/runs" params={{ project: projectId }} />
        </>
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
