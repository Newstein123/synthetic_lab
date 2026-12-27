import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { FlowBuilder } from "@/components/flows/flow-builder";
import { PageHeader } from "@/components/page-header";
import { FolderKanban, Workflow } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { flowTestOptions } from "@/lib/repo/flows";
import { getProject, listProjects } from "@/lib/repo/projects";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).flows.builder.newTitle };
}

export default async function NewFlowPage({ searchParams }: PageProps<"/[lang]/flows/new">) {
  const { db } = await requireSession();
  const t = (await getMessages()).flows;
  const { project: projectId, first } = await searchParams;
  if (typeof projectId !== "string") {
    // No project picked yet: go straight there when there's only one, otherwise ask which.
    const projects = await listProjects(db);
    if (projects.length === 1) redirect(`/flows/new?project=${projects[0].id}`);
    return (
      <>
        <PageHeader title={t.builder.newTitle} description={t.description} back={{ href: "/flows", label: t.title }} />
        {projects.length ? (
          <section className="space-y-3">
            <h2 className="font-semibold">{t.pickProject}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/flows/new?project=${p.id}`}
                    className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm font-medium transition-shadow hover:shadow-md"
                  >
                    <FolderKanban className="size-4 text-muted-foreground" /> {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <EmptyState icon={FolderKanban} title={t.needProject} />
        )}
      </>
    );
  }
  const [project, tests] = await Promise.all([orNotFound(getProject(db, projectId)), flowTestOptions(db, projectId)]);
  return (
    <>
      <PageHeader title={t.builder.newTitle} description={t.description} back={{ href: `/projects/${project.id}`, label: project.name }} />
      {tests.length ? <FlowBuilder projectId={project.id} tests={tests} firstStep={typeof first === "string" ? first : undefined} /> : <EmptyState icon={Workflow} title={t.needTests} />}
    </>
  );
}
