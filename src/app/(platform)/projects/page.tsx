import Link from "next/link";
import { connection } from "next/server";
import { FolderKanban, Globe, Plus } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatRelative } from "@/lib/format";
import { listProjects } from "@/lib/repo/projects";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  await connection();
  const projects = await listProjects();
  return (
    <>
      <PageHeader
        title="Projects"
        description="Each project connects one authorized website with its synthetic users, scenarios and test history."
        actions={
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus /> New project
          </Link>
        }
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project and connect a website you are authorized to test."
          action={
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> New project
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="group">
              <Card className="h-full gap-4 p-5 transition-shadow group-hover:shadow-md group-hover:ring-primary/30">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                    <FolderKanban className="size-5" />
                  </div>
                  {p.is_demo && <DemoBadge />}
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold group-hover:text-primary">{p.name}</h3>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{p.description || "No description"}</p>
                </div>
                {p.application && (
                  <div className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                    <Globe className="size-3.5 shrink-0" />
                    <span className="truncate">{p.application.base_url}</span>
                  </div>
                )}
                <div className="mt-auto grid grid-cols-3 gap-2 border-t pt-4 text-center">
                  {[
                    ["Users", p.synthetic_user_count],
                    ["Scenarios", p.scenario_count],
                    ["Runs", p.run_count],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <div className="text-lg font-semibold tabular-nums">{value}</div>
                      <div className="text-xs text-muted-foreground">{label}</div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {p.last_run_at ? `Last run ${formatRelative(p.last_run_at)}` : "Never run"}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
