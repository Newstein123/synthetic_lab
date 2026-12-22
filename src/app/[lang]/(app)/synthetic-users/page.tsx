import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PersonaStudio } from "@/components/personas/studio";
import { buttonVariants } from "@/components/ui/button";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { toProfile } from "@/lib/domain";
import { listPersonas } from "@/lib/repo/personas";
import { listProjects } from "@/lib/repo/projects";
import { findSimilarPersonas } from "@/lib/research/diversity";
import { similarityReason } from "@/components/personas/persona-card";
import { fmt } from "@/i18n/format";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).personas.metaTitle };
}

export default async function SyntheticUsersPage({ searchParams }: PageProps<"/[lang]/synthetic-users">) {
  const { db } = await requireSession();
  const t = (await getMessages()).personas;
  const requested = (await searchParams).project;
  const projects = await listProjects(db);
  const project = projects.find((p) => p.id === requested) ?? projects[0];

  const header = (
    <PageHeader
      title={t.title}
      description={t.description}
    />
  );
  if (!project) {
    return (
      <>
        {header}
        <EmptyState
          icon={FolderKanban}
          title={t.noProjectTitle}
          description={t.noProjectDescription}
          action={
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> {t.newProject}
            </Link>
          }
        />
      </>
    );
  }

  const personas = await listPersonas(db, { projectId: project.id });
  const warnings: Record<string, string> = {};
  for (const pair of findSimilarPersonas(personas.map(toProfile))) {
    const a = personas[pair.a];
    const b = personas[pair.b];
    warnings[b.id] = fmt(t.similarToExisting, { name: a.name, reason: similarityReason(t, pair.reason) });
  }

  return (
    <>
      {header}
      <PersonaStudio
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        project={project}
        personas={personas.map((p) => ({ ...toProfile(p), id: p.id, version: p.version, source: p.source, is_demo: p.is_demo }))}
        warnings={warnings}
        aiEnabled={aiStatus().configured}
      />
    </>
  );
}
