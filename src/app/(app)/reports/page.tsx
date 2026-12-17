import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ReportList } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listReports } from "@/lib/repo/reports";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { db } = await requireSession();
  const projectId = (await searchParams).project;
  const reports = await listReports(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader title="Reports" description="Research reports generated from stored simulation results. Every finding links to its source responses." />
      {reports.length ? (
        <ReportList reports={reports} />
      ) : (
        <EmptyState
          icon={FileText}
          title="No reports yet"
          description="A report is generated automatically when a simulation run finishes."
          action={<Link href="/experiments" className={buttonVariants()}>Go to experiments</Link>}
        />
      )}
    </>
  );
}
