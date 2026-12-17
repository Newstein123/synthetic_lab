import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { DeleteButton } from "@/components/delete-button";
import { DuplicateButton, RunAgainButton } from "@/components/experiments/experiment-actions";
import { ExperimentBuilder } from "@/components/experiments/experiment-builder";
import { PageHeader } from "@/components/page-header";
import { PersonaAvatar } from "@/components/persona-avatar";
import { RunTable } from "@/components/tables";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { config } from "@/lib/config";
import { EXPERIMENT_TYPE_INFO, type ExperimentType } from "@/lib/domain";
import { builderProjects } from "@/lib/repo/builder-data";
import { getExperiment } from "@/lib/repo/experiments";
import { listRuns } from "@/lib/repo/runs";
import { listStimuli } from "@/lib/repo/stimuli";
import { StimulusGallery } from "@/components/stimuli/stimulus-gallery";

export const metadata: Metadata = { title: "Experiment" };

export default async function ExperimentPage({ params }: PageProps<"/experiments/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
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
      title={`Delete ${experiment.name}?`}
      description="This deletes the experiment and all of its simulation runs, findings and reports."
      redirectTo="/experiments"
    />
  );

  if (runs.length === 0) {
    const builderProject = projects.find((p) => p.id === experiment.project_id) ?? { id: project.id, name: project.name, personas: [], test_url: null, has_session: false };
    return (
      <>
        <PageHeader
          title={experiment.name}
          badge={experiment.is_demo ? <DemoBadge /> : undefined}
          description={`${project.name} · Draft: editable until the first simulation runs.`}
          back={{ href: `/projects/${project.id}`, label: project.name }}
          actions={deleteButton}
        />
        <ExperimentBuilder
          projects={[builderProject]}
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
        description={`${project.name} · ${EXPERIMENT_TYPE_INFO[type]?.label ?? type}`}
        back={{ href: `/projects/${project.id}`, label: project.name }}
        actions={
          <>
            <RunAgainButton experimentId={id} disabled={!ai.configured || personas.length === 0} />
            <DuplicateButton experimentId={id} />
            {deleteButton}
          </>
        }
      />
      <p className="mb-6 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        <Lock className="size-4" /> This experiment has been run, so its design is locked to keep runs comparable. Run it
        again to check stability, or duplicate it to change the design.
      </p>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Design</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {[
              ["Objective", experiment.objective],
              ["Hypothesis", experiment.hypothesis],
              ["Additional context", experiment.additional_context],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="whitespace-pre-wrap">{value || <span className="text-muted-foreground">Not provided</span>}</p>
              </div>
            ))}
            <div>
              <p className="text-xs font-medium text-muted-foreground">Questions</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">
                {questions.map((q) => (
                  <li key={q.id}>
                    {q.text}
                    {q.success_criteria && <span className="block text-xs text-muted-foreground">Completed when: {q.success_criteria}</span>}
                  </li>
                ))}
              </ol>
            </div>
            {stimuli.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Screens shown to participants</p>
                <StimulusGallery items={stimuli.map((st, i) => ({ key: st.id, ref: `S${i + 1}`, caption: st.caption, url: st.url }))} />
              </div>
            )}
            {experiment.evaluation_criteria.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">Evaluation criteria</p>
                <p>{experiment.evaluation_criteria.join(" · ")}</p>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Participants</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {personas.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <PersonaAvatar name={p.name} seed={p.id} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-muted-foreground">current v{p.version}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              New runs use each persona&apos;s current version. Past runs keep the version they used.
            </p>
          </CardContent>
        </Card>
      </div>
      <section className="mt-6 space-y-3">
        <h2 className="font-semibold">Runs</h2>
        <RunTable runs={runRows} showProject={false} />
      </section>
    </>
  );
}
