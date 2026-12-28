import type { Metadata } from "next";
import Link from "next/link";
import { Link2Off, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { LinkCheckList } from "@/components/link-checks/link-check-list";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { listLinkChecks } from "@/lib/repo/link-checks";
import { getProject } from "@/lib/repo/projects";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).linkChecks.title };
}

export default async function LinkChecksPage({ searchParams }: PageProps<"/[lang]/link-checks">) {
  const { db } = await requireSession();
  const t = (await getMessages()).linkChecks;
  const project = (await searchParams).project;
  const projectId = typeof project === "string" ? project : undefined;
  const [checks, proj] = await Promise.all([listLinkChecks(db, { projectId }), projectId ? getProject(db, projectId).catch(() => null) : null]);
  const newHref = projectId ? `/link-checks/new?project=${projectId}` : "/link-checks/new";
  const action = (
    <Link href={newHref} className={buttonVariants()}>
      <Plus /> {t.newCheck}
    </Link>
  );
  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        back={proj ? { href: `/projects/${proj.id}`, label: proj.name } : undefined}
        actions={action}
      />
      {checks.length ? (
        <LinkCheckList checks={checks} showProject={!projectId} />
      ) : (
        <EmptyState icon={Link2Off} title={t.emptyTitle} description={t.empty} action={action} />
      )}
    </>
  );
}
