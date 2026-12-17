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
import { EXPERIMENT_TYPE_INFO, USABILITY_TEMPLATE_CRITERIA } from "@/lib/domain";
import { builderProjects } from "@/lib/repo/builder-data";

export const metadata: Metadata = { title: "New experiment" };

export default async function NewExperimentPage({ searchParams }: PageProps<"/experiments/new">) {
  const { db } = await requireSession();
  const params = await searchParams;
  const requested = params.project;
  const usability = params.type === "usability_test";
  const projects = await builderProjects(db);
  const project = projects.find((p) => p.id === requested) ?? projects[0];

  return (
    <>
      <PageHeader
        title="New research experiment"
        description="Synthetic participants only know the project context and what you write here. They answer as their persona and say when information is missing."
        back={{ href: "/experiments", label: "Experiments" }}
      />
      {!project ? (
        <EmptyState
          icon={FolderKanban}
          title="Create a project first"
          action={
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> New project
            </Link>
          }
        />
      ) : (
        <ExperimentBuilder
          projects={projects}
          aiEnabled={aiStatus().configured}
          limits={{ maxQuestions: config.limits.maxQuestions, maxParticipants: config.limits.maxParticipants }}
          initial={{
            project_id: project.id,
            name: "",
            type: usability ? "usability_test" : "problem_discovery",
            objective: "",
            hypothesis: "",
            additional_context: "",
            evaluation_criteria: EXPERIMENT_TYPE_INFO[usability ? "usability_test" : "problem_discovery"].criteria,
            questions: EXPERIMENT_TYPE_INFO[usability ? "usability_test" : "problem_discovery"].questions,
            success_criteria: usability ? USABILITY_TEMPLATE_CRITERIA : [],
            max_steps_per_task: 12,
            use_test_session: false,
            participant_ids: project.personas.slice(0, config.limits.maxParticipants).map((p) => p.id),
          }}
        />
      )}
    </>
  );
}
