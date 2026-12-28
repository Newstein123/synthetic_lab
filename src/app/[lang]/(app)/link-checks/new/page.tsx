import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderKanban, Globe } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { LinkCheckForm } from "@/components/link-checks/link-check-form";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { getProject, listProjects } from "@/lib/repo/projects";
import { isUsable, listTestLogins } from "@/lib/repo/test-sessions";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).linkChecks.newCheck };
}

export default async function NewLinkCheckPage({ searchParams }: PageProps<"/[lang]/link-checks/new">) {
  const { db } = await requireSession();
  const t = (await getMessages()).linkChecks;
  const projectId = (await searchParams).project;

  if (typeof projectId !== "string") {
    // Only projects with an authorized website can be checked; go straight there when there's one.
    const projects = (await listProjects(db)).filter((p) => p.test_url && p.test_authorized_at);
    if (projects.length === 1) redirect(`/link-checks/new?project=${projects[0].id}`);
    return (
      <>
        <PageHeader title={t.newCheck} description={t.description} back={{ href: "/link-checks", label: t.title }} />
        {projects.length ? (
          <section className="space-y-3">
            <h2 className="font-semibold">{t.pickProject}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/link-checks/new?project=${p.id}`}
                    className="flex items-start gap-3 rounded-xl border bg-card p-4 text-sm transition-shadow hover:shadow-md"
                  >
                    <FolderKanban className="mt-0.5 size-4 text-muted-foreground" />
                    <span>
                      <span className="block font-medium">{p.name}</span>
                      <span className="block break-all text-xs text-muted-foreground">{p.test_url}</span>
                    </span>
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

  const [project, logins] = await Promise.all([orNotFound(getProject(db, projectId)), listTestLogins(db, projectId)]);
  return (
    <>
      <PageHeader title={t.newCheck} description={t.description} back={{ href: `/projects/${project.id}`, label: project.name }} />
      {project.test_url && project.test_authorized_at ? (
        <LinkCheckForm
          projectId={project.id}
          startUrl={project.test_url}
          logins={logins.filter((l) => isUsable(l)).map((l) => ({ id: l.id, label: l.label }))}
        />
      ) : (
        <EmptyState
          icon={Globe}
          title={t.needSite}
          action={
            <Link href={`/projects/${project.id}`} className={buttonVariants()}>
              {project.name}
            </Link>
          }
        />
      )}
    </>
  );
}
