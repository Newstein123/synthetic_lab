import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { LoadDemoButton } from "@/components/load-demo-button";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { PRODUCT_STAGE_LABELS, type PRODUCT_STAGES } from "@/lib/domain";
import { formatRelative } from "@/lib/format";
import { listProjects } from "@/lib/repo/projects";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const { db } = await requireSession();
  const showArchived = (await searchParams).archived === "1";
  const projects = await listProjects(db, { includeArchived: showArchived });

  return (
    <>
      <PageHeader
        title="Projects"
        description="Each project is a research workspace for one product idea."
        actions={
          <>
            <Link href={showArchived ? "/projects" : "/projects?archived=1"} className={buttonVariants({ variant: "outline" })}>
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> New project
            </Link>
          </>
        }
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project for the product you want to research, or load the labelled InvoicePro demo."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus /> Create project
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
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Archived</span>
                    )}
                  </div>
                </div>
                <p className="line-clamp-3 text-sm text-muted-foreground">{p.description || "No description yet."}</p>
                <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{PRODUCT_STAGE_LABELS[p.product_stage as (typeof PRODUCT_STAGES)[number]] ?? p.product_stage}</span>
                  {p.target_market && <span>· {p.target_market}</span>}
                  <span>· Created {formatRelative(p.created_at)}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
