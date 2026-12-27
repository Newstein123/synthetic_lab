import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ExperimentBuilder } from "@/components/experiments/experiment-builder";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { experimentTemplate, offeredExperimentTypes } from "@/lib/domain";
import { builderProjects } from "@/lib/repo/builder-data";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).experiments.newMetaTitle };
}

export default async function NewExperimentPage({ searchParams }: PageProps<"/[lang]/experiments/new">) {
  const { db } = await requireSession();
  const t = (await getMessages()).experiments;
  const params = await searchParams;
  const requested = params.project;
  const types = offeredExperimentTypes(config.researchTypes);
  // A usability test unless another offered type is asked for (?type=…).
  const type = types.find((option) => option === params.type) ?? "usability_test";
  const projects = await builderProjects(db);
  const project = projects.find((p) => p.id === requested) ?? projects[0];
  const template = experimentTemplate(type, project?.research_language ?? "en");

  return (
    <>
      <PageHeader
        title={t.newTitle}
        description={t.newDescription}
        back={{ href: "/experiments", label: t.backToList }}
      />
      {!project ? (
        <EmptyState
          icon={FolderKanban}
          title={t.noProjectTitle}
          action={
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> {t.newProject}
            </Link>
          }
        />
      ) : (
        <ExperimentBuilder
          projects={projects}
          types={types}
          aiEnabled={aiStatus().configured}
          limits={{ maxQuestions: config.limits.maxQuestions, maxParticipants: config.limits.maxParticipants }}
          initial={{
            project_id: project.id,
            name: "",
            type,
            objective: "",
            hypothesis: "",
            additional_context: "",
            evaluation_criteria: template.criteria,
            questions: template.questions,
            success_criteria: template.successCriteria,
            max_steps_per_task: 12,
            use_test_session: false,
            test_session_id: null,
            participant_ids: project.personas.slice(0, config.limits.maxParticipants).map((p) => p.id),
          }}
        />
      )}
    </>
  );
}
