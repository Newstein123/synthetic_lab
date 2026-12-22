import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { LoadDemoButton } from "@/components/load-demo-button";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";
import { requireSession } from "@/lib/auth";
import type { PRODUCT_STAGES } from "@/lib/domain";
import { formatRelative } from "@/lib/format";
import { listProjects } from "@/lib/repo/projects";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).projects.title };
}

export default async function ProjectsPage({ searchParams }: PageProps<"/[lang]/projects">) {
  const messages = await getMessages();
  const t = messages.projects;
  const locale = await getLocale();
  const { db } = await requireSession();
  const showArchived = (await searchParams).archived === "1";
  const projects = await listProjects(db, { includeArchived: showArchived });

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <>
            <Link href={showArchived ? "/projects" : "/projects?archived=1"} className={buttonVariants({ variant: "outline" })}>
              {showArchived ? t.hideArchived : t.showArchived}
            </Link>
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> {t.newProject}
            </Link>
          </>
        }
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus /> {t.createProject}
              </Link>
              <LoadDemoButton variant="outline" />
            </div>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="group">
              <Card className={cn("h-full gap-3 p-5 transition-shadow group-hover:shadow-md", p.status === "archived" && "opacity-70")}>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold group-hover:text-primary">{p.name}</h2>
                  <div className="flex gap-1.5">
                    {p.is_demo && <DemoBadge />}
                    {p.status === "archived" && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t.archived}</span>
                    )}
                  </div>
                </div>
                <p className="line-clamp-3 text-sm text-muted-foreground">{p.description || t.noDescription}</p>
                <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{messages.domain.productStage[p.product_stage as (typeof PRODUCT_STAGES)[number]] ?? p.product_stage}</span>
                  {p.target_market && <span>· {p.target_market}</span>}
                  <span>· {fmt(t.created, { when: formatRelative(p.created_at, locale) })}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
