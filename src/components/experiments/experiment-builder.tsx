"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Play, Save, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import { experimentTemplate, isUsability, type ExperimentType, type ResearchLanguage } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { StimuliPanel, type StimulusItem } from "@/components/stimuli/stimuli-panel";
import { TestLoginsPanel } from "@/components/projects/test-logins-panel";
import { newQuestion, QuestionList, type QuestionDraft } from "./question-list";

export interface BuilderPersona {
  id: string;
  name: string;
  occupation: string;
  version: number;
}

export interface BuilderProject {
  id: string;
  name: string;
  research_language: ResearchLanguage;
  personas: BuilderPersona[];
  /** Authorized website for usability tests, if set. */
  test_url: string | null;
  /** Saved test logins; `usable` when saved and unexpired. */
  logins: { id: string; label: string; usable: boolean }[];
}

export interface ExperimentValues {
  id?: string;
  project_id: string;
  name: string;
  type: ExperimentType;
  objective: string;
  hypothesis: string;
  additional_context: string;
  evaluation_criteria: string[];
  questions: string[];
  success_criteria: string[];
  max_steps_per_task: number;
  use_test_session: boolean;
  /** Which saved login a logged-in test starts with. */
  test_session_id: string | null;
  participant_ids: string[];
}

export function ExperimentBuilder({
  projects,
  types: offered,
  initial,
  aiEnabled,
  limits,
  stimuli = [],
}: {
  projects: BuilderProject[];
  /** Types to choose from; with only one, no choice is shown. */
  types: ExperimentType[];
  initial: ExperimentValues;
  aiEnabled: boolean;
  limits: { maxQuestions: number; maxParticipants: number };
  stimuli?: StimulusItem[];
}) {
  const messages = useMessages();
  const t = messages.experiments;
  const types = messages.domain.experimentType;
  const router = useRouter();
  const editing = Boolean(initial.id);
  const [form, setForm] = useState(initial);
  const [criteria, setCriteria] = useState(initial.evaluation_criteria.join("\n"));
  const [questions, setQuestions] = useState<QuestionDraft[]>(() =>
    initial.questions.map((t, i) => newQuestion(t, `q-${i}`, initial.success_criteria[i] ?? "")),
  );
  const [busy, setBusy] = useState<"save" | "run" | "suggest" | null>(null);
  const [rationale, setRationale] = useState<string | null>(null);

  const project = projects.find((p) => p.id === form.project_id);
  // The chosen login, or the project's first usable one when none (or another project's) is chosen.
  const login = project?.logins.find((l) => l.id === form.test_session_id) ?? project?.logins.find((l) => l.usable);
  const loginId = login?.id ?? null;
  const personas = project?.personas ?? [];
  const set = <K extends keyof ExperimentValues>(k: K, v: ExperimentValues[K]) => setForm((f) => ({ ...f, [k]: v }));
  const language = project?.research_language ?? "en";
  const info = experimentTemplate(form.type, language);
  const usability = isUsability(form.type);
  // Wording for the chosen type: usability tests talk about tasks and testers.
  const c = usability ? { ...t, ...t.usability } : t;
  // Empty, or still exactly this type's template: safe to replace without asking.
  const questionsUntouched =
    questions.every((q) => !q.text.trim()) ||
    (questions.length === info.questions.length && questions.every((q, i) => q.text.trim() === info.questions[i]));

  function applyTemplate(type: ExperimentType) {
    const template = experimentTemplate(type, language);
    setQuestions(template.questions.map((q, i) => newQuestion(q, undefined, template.successCriteria[i] ?? "")));
    setCriteria(template.criteria.join("\n"));
  }

  function changeType(type: ExperimentType) {
    set("type", type);
    if (questionsUntouched || window.confirm(t.confirmReplaceTemplate)) applyTemplate(type);
  }

  async function suggest() {
    if (!questionsUntouched && !window.confirm(t.confirmReplaceAi)) return;
    setBusy("suggest");
    try {
      const { plan } = await api<{ plan: { questions: string[]; evaluation_criteria: string[]; rationale: string } }>(
        "/api/ai/experiments/suggest",
        {
          method: "POST",
          body: {
            project_id: form.project_id,
            type: form.type,
            objective: form.objective,
            hypothesis: form.hypothesis,
            additional_context: form.additional_context,
          },
        },
      );
      setQuestions(plan.questions.map((q) => newQuestion(q)));
      setCriteria(plan.evaluation_criteria.join("\n"));
      setRationale(plan.rationale);
      toast.success(t.suggestionsAdded);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  function body() {
    return {
      name: form.name,
      type: form.type,
      objective: form.objective,
      hypothesis: form.hypothesis,
      additional_context: form.additional_context,
      evaluation_criteria: criteria
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      questions: questions.filter((q) => q.text.trim()).map((q) => q.text.trim()),
      success_criteria: usability ? questions.filter((q) => q.text.trim()).map((q) => q.criteria.trim()) : [],
      max_steps_per_task: form.max_steps_per_task,
      use_test_session: usability && form.use_test_session,
      test_session_id: usability && form.use_test_session ? loginId : null,
      participant_ids: form.participant_ids,
    };
  }

  async function save(run: boolean) {
    setBusy(run ? "run" : "save");
    try {
      let id = form.id;
      if (id) {
        await api(`/api/experiments/${id}`, { method: "PATCH", body: body() });
      } else {
        const { experiment } = await api<{ experiment: { id: string } }>("/api/experiments", {
          method: "POST",
          body: { ...body(), project_id: form.project_id },
        });
        id = experiment.id;
      }
      if (run) {
        const { run: created } = await api<{ run: { id: string } }>(`/api/experiments/${id}/runs`, { method: "POST" });
        toast.success(t.runStarted);
        router.push(`/runs/${created.id}`);
        return;
      }
      toast.success(t.saved);
      if (!form.id) router.push(`/experiments/${id}`);
      else router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  const toggleParticipant = (id: string) =>
    set(
      "participant_ids",
      form.participant_ids.includes(id) ? form.participant_ids.filter((p) => p !== id) : [...form.participant_ids, id],
    );

  const validQuestions = questions.filter((q) => q.text.trim()).length;
  const missingCriteria = usability && questions.some((q) => q.text.trim() && !q.criteria.trim());
  const missingSite = usability && !project?.test_url;
  const missingSession = usability && form.use_test_session && !login?.usable;
  const canRun = aiEnabled && validQuestions > 0 && form.participant_ids.length > 0 && form.name.trim() && !missingCriteria && !missingSite && !missingSession;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
      className="grid gap-6 lg:grid-cols-3"
    >
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>{c.designTitle}</CardTitle>
            <CardDescription>{c.designDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {!editing && (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="e-project">{t.project}</Label>
                  <NativeSelect
                    id="e-project"
                    value={form.project_id}
                    onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value, participant_ids: [], test_session_id: null }))}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-name">{t.name}</Label>
                <Input id="e-name" required maxLength={160} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={c.namePlaceholder} />
              </div>
              {offered.length > 1 && (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="e-type">{t.type}</Label>
                  <NativeSelect id="e-type" value={form.type} onChange={(e) => changeType(e.target.value as ExperimentType)}>
                    {offered.map((type) => (
                      <option key={type} value={type}>
                        {types[type].label}
                      </option>
                    ))}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">{types[form.type].description}</p>
                  {!usability && project?.test_url && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
                      <span>
                        {t.interviewNoticeBefore} <span className="font-medium break-all">{project.test_url}</span>
                        {t.interviewNoticeAfter}
                      </span>
                      <Button type="button" size="sm" variant="outline" onClick={() => changeType("usability_test")}>
                        {t.switchToUsability}
                      </Button>
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="e-objective">{t.researchObjective}</Label>
                <Textarea id="e-objective" rows={3} maxLength={2000} value={form.objective} onChange={(e) => set("objective", e.target.value)} placeholder={c.objectivePlaceholder} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="e-hypothesis">{t.researchHypothesis}</Label>
                <Textarea id="e-hypothesis" rows={3} maxLength={2000} value={form.hypothesis} onChange={(e) => set("hypothesis", e.target.value)} placeholder={c.hypothesisPlaceholder} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-context">{c.contextLabel}</Label>
                <Textarea
                  id="e-context"
                  rows={4}
                  maxLength={6000}
                  value={form.additional_context}
                  onChange={(e) => set("additional_context", e.target.value)}
                  placeholder={c.contextPlaceholder}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-criteria">
                  {t.evaluationCriteria} <span className="font-normal text-muted-foreground">{t.onePerLine}</span>
                </Label>
                <Textarea id="e-criteria" rows={3} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>{usability ? t.tasks : t.researchQuestions}</CardTitle>
              <CardDescription>
                {usability
                  ? t.tasksDescription
                  : t.questionsDescription}
              </CardDescription>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate(form.type)}>
                <Wand2 /> {t.template}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={suggest} disabled={!aiEnabled || busy !== null || usability}>
                {busy === "suggest" ? <Loader2 className="animate-spin" /> : <Sparkles />} {t.suggestWithAi}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {rationale && <p className="rounded-md bg-indigo-50 px-3 py-2 text-xs text-indigo-900">{fmt(t.aiRationale, { rationale })}</p>}
            <QuestionList questions={questions} onChange={setQuestions} max={limits.maxQuestions} tasks={usability} />
            {usability && (
              <div className="flex items-center gap-3 pt-2">
                <Label htmlFor="e-steps" className="shrink-0">
                  {t.stepLimit}
                </Label>
                <Input
                  id="e-steps"
                  type="number"
                  min={3}
                  max={25}
                  className="w-24"
                  value={form.max_steps_per_task}
                  onChange={(e) => set("max_steps_per_task", Math.max(3, Math.min(25, Number(e.target.value) || 12)))}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {usability ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.websiteTitle}</CardTitle>
              <CardDescription>{t.websiteDescription}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              {project?.test_url ? (
                <div className="space-y-3">
                  <p className="font-medium break-all">{project.test_url}</p>
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-primary"
                      checked={form.use_test_session}
                      onChange={(e) => set("use_test_session", e.target.checked)}
                    />
                    <span>
                      {t.startLoggedIn}
                      <span className="block text-xs text-muted-foreground">
                        {project.logins.some((l) => l.usable)
                          ? t.sessionShared
                          : t.noSession}
                      </span>
                    </span>
                  </label>
                  {form.use_test_session && project.logins.length > 0 && (
                    <div className="max-w-80 space-y-1.5 pl-6">
                      <Label htmlFor="e-login">{t.loginToUse}</Label>
                      <NativeSelect id="e-login" value={loginId ?? ""} onChange={(e) => set("test_session_id", e.target.value)}>
                        {project.logins.map((l) => (
                          <option key={l.id} value={l.id} disabled={!l.usable}>
                            {l.usable ? l.label : fmt(t.loginNotReady, { label: l.label })}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}
                  {form.use_test_session && !project.logins.some((l) => l.usable) && <TestLoginsPanel projectId={project.id} />}
                </div>
              ) : (
                <p className="text-amber-800">
                  {t.noTestSite}{" "}
                  <Link href={`/projects/${form.project_id}`} className="font-medium underline">
                    {t.setOnProject}
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <StimuliPanel experimentId={initial.id ?? null} stimuli={stimuli} />
        )}
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{c.participantsTitle}</CardTitle>
            <CardDescription>
              {fmt(c.participantsSelected, { selected: form.participant_ids.length, max: limits.maxParticipants })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {personas.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t.noPersonas}{" "}
                <Link href={`/synthetic-users?project=${form.project_id}`} className="font-medium text-primary hover:underline">
                  {t.createSomeFirst}
                </Link>
              </p>
            ) : (
              <ul className="space-y-1.5">
                {personas.map((p) => {
                  const checked = form.participant_ids.includes(p.id);
                  const full = !checked && form.participant_ids.length >= limits.maxParticipants;
                  return (
                    <li key={p.id}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors",
                          checked ? "border-primary/40 bg-accent/60" : "hover:bg-muted",
                          full && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <input type="checkbox" className="size-4 accent-primary" checked={checked} disabled={full} onChange={() => toggleParticipant(p.id)} />
                        <PersonaAvatar name={p.name} seed={p.id} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{p.occupation}</span>
                        </span>
                        <span className="text-[11px] text-muted-foreground">v{p.version}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <div className="text-sm text-muted-foreground">
              {plural(c.questionCount, validQuestions)} × {plural(c.participantCount, form.participant_ids.length)} ={" "}
              <strong className="text-foreground">
                {fmt(usability ? t.taskAttemptsTotal : t.responsesTotal, { count: validQuestions * form.participant_ids.length })}
              </strong>
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={busy !== null}>
              {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} {t.saveDraft}
            </Button>
            <Button type="button" className="w-full" disabled={!canRun || busy !== null} onClick={() => save(true)}>
              {busy === "run" ? <Loader2 className="animate-spin" /> : <Play />} {c.saveAndStart}
            </Button>
            {missingCriteria && <p className="text-xs text-amber-800">{t.missingCriteria}</p>}
            {missingSite && <p className="text-xs text-amber-800">{t.missingSite}</p>}
            {missingSession && <p className="text-xs text-amber-800">{t.missingSession}</p>}
            {!aiEnabled && (
              <p className="text-xs text-amber-800">{t.noAi}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
