import type { Metadata } from "next";
import Link from "next/link";
import { Lock, Workflow } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { DeleteButton } from "@/components/delete-button";
import { DuplicateButton, RunAgainButton } from "@/components/experiments/experiment-actions";
import { ExperimentBuilder } from "@/components/experiments/experiment-builder";
import { PageHeader } from "@/components/page-header";
import { PersonaAvatar } from "@/components/persona-avatar";
import { RunTable } from "@/components/tables";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { config } from "@/lib/config";
import { isUsability, offeredExperimentTypes, type ExperimentType, type ResearchLanguage } from "@/lib/domain";
import { builderProjects } from "@/lib/repo/builder-data";
import { getExperiment } from "@/lib/repo/experiments";
import { listRuns } from "@/lib/repo/runs";
import { listStimuli } from "@/lib/repo/stimuli";
import { StimulusGallery } from "@/components/stimuli/stimulus-gallery";
import { fmt } from "@/i18n/format";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).experiments.detailMetaTitle };
}

export default async function ExperimentPage({ params }: PageProps<"/[lang]/experiments/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
  const messages = await getMessages();
  const t = messages.experiments;
  const [{ experiment, questions, participantIds, runs }, projects, runRows, stimuli] = await Promise.all([
    orNotFound(getExperiment(db, id)),
    builderProjects(db),
    listRuns(db, { experimentId: id }),
    listStimuli(db, id),
  ]);
  const ai = aiStatus();
  const type = experiment.type as ExperimentType;
  const project = experiment.projects!;
  const deleteButton = (
    <DeleteButton
      url={`/api/experiments/${id}`}
      title={fmt(t.deleteTitle, { name: experiment.name })}
      description={t.deleteDescription}
      redirectTo="/experiments"
    />
  );

  if (runs.length === 0) {
    const builderProject = projects.find((p) => p.id === experiment.project_id) ?? { id: project.id, name: project.name, research_language: project.research_language as ResearchLanguage, personas: [], test_url: null, logins: [] };
    return (
      <>
        <PageHeader
          title={experiment.name}
          badge={experiment.is_demo ? <DemoBadge /> : undefined}
          description={fmt(t.draftDescription, { project: project.name })}
          back={{ href: `/projects/${project.id}`, label: project.name }}
          actions={deleteButton}
        />
        <ExperimentBuilder
          projects={[builderProject]}
          types={offeredExperimentTypes(config.researchTypes, type)}
          aiEnabled={ai.configured}
          limits={{ maxQuestions: config.limits.maxQuestions, maxParticipants: config.limits.maxParticipants }}
          stimuli={stimuli.map((st) => ({ id: st.id, caption: st.caption, url: st.url }))}
          initial={{
            id,
            project_id: experiment.project_id,
            name: experiment.name,
            type,
            objective: experiment.objective,
            hypothesis: experiment.hypothesis,
            additional_context: experiment.additional_context,
            evaluation_criteria: experiment.evaluation_criteria,
            questions: questions.map((q) => q.text),
            success_criteria: questions.map((q) => q.success_criteria ?? ""),
            max_steps_per_task: experiment.max_steps_per_task,
            use_test_session: experiment.use_test_session,
            test_session_id: experiment.test_session_id,
            participant_ids: participantIds,
          }}
        />
      </>
    );
  }

  const personas = (projects.find((p) => p.id === experiment.project_id)?.personas ?? []).filter((p) => participantIds.includes(p.id));

  return (
    <>
      <PageHeader
        title={experiment.name}
        badge={experiment.is_demo ? <DemoBadge /> : undefined}
        description={`${project.name} · ${messages.domain.experimentType[type]?.label ?? type}`}
        back={{ href: `/projects/${project.id}`, label: project.name }}
        actions={
          <>
            <RunAgainButton experimentId={id} disabled={!ai.configured || personas.length === 0} />
            {isUsability(type) && (
              <Link href={`/flows/new?project=${project.id}&first=${id}`} className={buttonVariants({ variant: "outline" })}>
                <Workflow /> {messages.flows.addToFlow}
              </Link>
            )}
            <DuplicateButton experimentId={id} />
            {deleteButton}
          </>
        }
      />
      <p className="mb-6 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        <Lock className="size-4" /> {t.lockedNotice}
      </p>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t.design}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {[
              [t.objective, experiment.objective],
              [t.hypothesis, experiment.hypothesis],
              [t.additionalContext, experiment.additional_context],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="whitespace-pre-wrap">{value || <span className="text-muted-foreground">{messages.common.notProvided}</span>}</p>
              </div>
            ))}
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t.questions}</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">
                {questions.map((q) => (
                  <li key={q.id}>
                    {q.text}
                    {q.success_criteria && <span className="block text-xs text-muted-foreground">{fmt(t.completedWhen, { criteria: q.success_criteria })}</span>}
                  </li>
                ))}
              </ol>
            </div>
            {stimuli.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">{t.screensShown}</p>
                <StimulusGallery items={stimuli.map((st, i) => ({ key: st.id, ref: `S${i + 1}`, caption: st.caption, url: st.url }))} />
              </div>
            )}
            {experiment.evaluation_criteria.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t.evaluationCriteria}</p>
                <p>{experiment.evaluation_criteria.join(" · ")}</p>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t.participants}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {personas.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <PersonaAvatar name={p.name} seed={p.id} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{fmt(t.currentVersion, { version: p.version })}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              {t.versionNote}
            </p>
          </CardContent>
        </Card>
      </div>
      <section className="mt-6 space-y-3">
        <h2 className="font-semibold">{t.runs}</h2>
        <RunTable runs={runRows} showProject={false} />
      </section>
    </>
  );
}
