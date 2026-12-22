import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ReportList } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { getMessages } from "@/i18n/server";
import { requireSession } from "@/lib/auth";
import { listReports } from "@/lib/repo/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).reports.listTitle };
}

export default async function ReportsPage({ searchParams }: PageProps<"/[lang]/reports">) {
  const t = (await getMessages()).reports;
  const { db } = await requireSession();
  const projectId = (await searchParams).project;
  const reports = await listReports(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader title={t.listTitle} description={t.listDescription} />
      {reports.length ? (
        <ReportList reports={reports} />
      ) : (
        <EmptyState
          icon={FileText}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={<Link href="/experiments" className={buttonVariants()}>{t.goToExperiments}</Link>}
        />
      )}
    </>
  );
}
