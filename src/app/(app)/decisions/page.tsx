import type { Metadata } from "next";
import { DecisionBoard } from "@/components/decisions/decision-board";
import { NativeSelectNav } from "@/components/native-select-nav";
import { PageHeader } from "@/components/page-header";
import { requireSession } from "@/lib/auth";
import type { DECISION_STATUSES, PRIORITIES } from "@/lib/domain";
import { listDecisions } from "@/lib/repo/decisions";
import { listProjects } from "@/lib/repo/projects";

export const metadata: Metadata = { title: "Decision Center" };

export default async function DecisionsPage({ searchParams }: PageProps<"/decisions">) {
  const { db } = await requireSession();
  const requested = (await searchParams).project;
  const projectId = typeof requested === "string" ? requested : null;
  const [decisions, projects] = await Promise.all([listDecisions(db, { projectId: projectId ?? undefined }), listProjects(db)]);

  return (
    <>
      <PageHeader
        title="Decision Center"
        description="Turn research findings into concrete next steps, such as real customer interviews, landing-page tests or prototypes."
        actions={
          <NativeSelectNav
            label="Project"
            value={projectId ?? ""}
            basePath="/decisions"
            param="project"
            options={[{ value: "", label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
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
