import type { Metadata } from "next";
import { DecisionBoard } from "@/components/decisions/decision-board";
import { NativeSelectNav } from "@/components/native-select-nav";
import { PageHeader } from "@/components/page-header";
import { getMessages } from "@/i18n/server";
import { requireSession } from "@/lib/auth";
import type { DECISION_STATUSES, PRIORITIES } from "@/lib/domain";
import { listDecisions } from "@/lib/repo/decisions";
import { listProjects } from "@/lib/repo/projects";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).decisions.title };
}

export default async function DecisionsPage({ searchParams }: PageProps<"/[lang]/decisions">) {
  const t = (await getMessages()).decisions;
  const { db } = await requireSession();
  const requested = (await searchParams).project;
  const projectId = typeof requested === "string" ? requested : null;
  const [decisions, projects] = await Promise.all([listDecisions(db, { projectId: projectId ?? undefined }), listProjects(db)]);

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <NativeSelectNav
            label={t.project}
            value={projectId ?? ""}
            basePath="/decisions"
            param="project"
            options={[{ value: "", label: t.allProjects }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
          />
        }
      />
      <DecisionBoard
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        defaultProjectId={projectId}
        decisions={decisions.map((d) => ({
          id: d.id,
          project_id: d.project_id,
          finding_id: d.finding_id,
          title: d.title,
          description: d.description,
          next_step: d.next_step,
          priority: d.priority as (typeof PRIORITIES)[number],
          status: d.status as (typeof DECISION_STATUSES)[number],
          is_demo: d.is_demo,
          project_name: d.projects?.name ?? "",
          finding: d.research_findings ? { id: d.research_findings.id, title: d.research_findings.title, run_id: d.research_findings.run_id } : null,
        }))}
      />
    </>
  );
}
