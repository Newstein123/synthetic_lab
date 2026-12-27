import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Workflow } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { FlowHowItWorks } from "@/components/flows/flow-how-it-works";
import { FlowList } from "@/components/flows/flow-list";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listFlows } from "@/lib/repo/flows";
import { getProject } from "@/lib/repo/projects";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).flows.title };
}

export default async function FlowsPage({ searchParams }: PageProps<"/[lang]/flows">) {
  const { db } = await requireSession();
  const t = (await getMessages()).flows;
  const project = (await searchParams).project;
  const projectId = typeof project === "string" ? project : undefined;
  const [flows, project_] = await Promise.all([listFlows(db, projectId), projectId ? getProject(db, projectId).catch(() => null) : null]);
  const newHref = projectId ? `/flows/new?project=${projectId}` : "/flows/new";
  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        back={project_ ? { href: `/projects/${project_.id}`, label: project_.name } : undefined}
        actions={
          <Link href={newHref} className={buttonVariants()}>
            <Plus /> {t.newFlow}
          </Link>
        }
      />
      {flows.length ? (
        <FlowList flows={flows} showProject={!projectId} />
      ) : (
        <div className="space-y-4">
          <FlowHowItWorks />
          <EmptyState
            icon={Workflow}
            title={t.emptyTitle}
            description={t.empty}
            action={
              <Link href={newHref} className={buttonVariants()}>
                <Plus /> {t.newFlow}
              </Link>
            }
          />
        </div>
      )}
    </>
  );
}
