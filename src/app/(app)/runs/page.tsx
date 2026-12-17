import type { Metadata } from "next";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { RunTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listRuns } from "@/lib/repo/runs";

export const metadata: Metadata = { title: "Simulation Runs" };

export default async function RunsPage({ searchParams }: PageProps<"/runs">) {
  const { db } = await requireSession();
  const projectId = (await searchParams).project;
  const runs = await listRuns(db, { projectId: typeof projectId === "string" ? projectId : undefined });
  return (
    <>
      <PageHeader title="Simulation Runs" description="Every run is recorded independently with the persona versions, configuration, model and prompts it used." />
      {runs.length ? (
        <RunTable runs={runs} />
      ) : (
        <EmptyState
          icon={PlayCircle}
          title="No simulations yet"
          description="Open an experiment and start a simulation to see runs here."
          action={<Link href="/experiments" className={buttonVariants()}>Go to experiments</Link>}
        />
      )}
    </>
  );
}
