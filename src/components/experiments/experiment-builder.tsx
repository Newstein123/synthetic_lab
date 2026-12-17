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
import { api, toastError } from "@/lib/api-client";
import { EXPERIMENT_TYPE_INFO, EXPERIMENT_TYPES, isUsability, USABILITY_TEMPLATE_CRITERIA, type ExperimentType } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { StimuliPanel, type StimulusItem } from "@/components/stimuli/stimuli-panel";
import { TestSessionPanel } from "@/components/projects/test-session-panel";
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
  personas: BuilderPersona[];
  /** Authorized website for usability tests, if set. */
  test_url: string | null;
  /** A saved, unexpired test login exists. */
  has_session: boolean;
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
  participant_ids: string[];
}

export function ExperimentBuilder({
  projects,
  initial,
  aiEnabled,
  limits,
  stimuli = [],
}: {
  projects: BuilderProject[];
  initial: ExperimentValues;
  aiEnabled: boolean;
  limits: { maxQuestions: number; maxParticipants: number };
  stimuli?: StimulusItem[];
}) {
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
  const personas = project?.personas ?? [];
  const set = <K extends keyof ExperimentValues>(k: K, v: ExperimentValues[K]) => setForm((f) => ({ ...f, [k]: v }));
  const info = EXPERIMENT_TYPE_INFO[form.type];
  const usability = isUsability(form.type);
  // Empty, or still exactly this type's template: safe to replace without asking.
  const questionsUntouched =
    questions.every((q) => !q.text.trim()) ||
    (questions.length === info.questions.length && questions.every((q, i) => q.text.trim() === info.questions[i]));

  function applyTemplate(type: ExperimentType) {
    const t = EXPERIMENT_TYPE_INFO[type];
    setQuestions(t.questions.map((q, i) => newQuestion(q, undefined, isUsability(type) ? USABILITY_TEMPLATE_CRITERIA[i] : "")));
    setCriteria(t.criteria.join("\n"));
  }

  function changeType(type: ExperimentType) {
    set("type", type);
    if (questionsUntouched || window.confirm("Replace the current questions with this type's template questions?")) applyTemplate(type);
  }

  async function suggest() {
    if (!questionsUntouched && !window.confirm("Replace the current questions and criteria with AI suggestions?")) return;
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
      toast.success("Suggestions added. Edit them as needed.");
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
        toast.success("Simulation started. It keeps running if you leave this page.");
        router.push(`/runs/${created.id}`);
        return;
      }
      toast.success("Experiment saved");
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
  const missingSession = usability && form.use_test_session && !project?.has_session;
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
            <CardTitle>Experiment design</CardTitle>
            <CardDescription>What do you want to learn, and what do you believe today?</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {!editing && (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="e-project">Project</Label>
                  <NativeSelect
                    id="e-project"
                    value={form.project_id}
                    onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value, participant_ids: [] }))}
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
                <Label htmlFor="e-name">Experiment name</Label>
                <Input id="e-name" required maxLength={160} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. How do freelancers invoice today?" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-type">Experiment type</Label>
                <NativeSelect id="e-type" value={form.type} onChange={(e) => changeType(e.target.value as ExperimentType)}>
                  {EXPERIMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {EXPERIMENT_TYPE_INFO[t].label}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">{info.description}</p>
                {!usability && project?.test_url && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
                    <span>
                      This type is an interview simulation: participants imagine answers and do not open your website. To
                      have them use <span className="font-medium break-all">{project.test_url}</span>, choose Usability Test.
                    </span>
                    <Button type="button" size="sm" variant="outline" onClick={() => changeType("usability_test")}>
                      Switch to Usability Test
                    </Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="e-objective">Research objective</Label>
                <Textarea id="e-objective" rows={3} maxLength={2000} value={form.objective} onChange={(e) => set("objective", e.target.value)} placeholder="What decision will this research inform?" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="e-hypothesis">Research hypothesis</Label>
                <Textarea id="e-hypothesis" rows={3} maxLength={2000} value={form.hypothesis} onChange={(e) => set("hypothesis", e.target.value)} placeholder="What do you currently believe is true?" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-context">Additional context / stimuli</Label>
                <Textarea
                  id="e-context"
                  rows={4}
                  maxLength={6000}
                  value={form.additional_context}
                  onChange={(e) => set("additional_context", e.target.value)}
                  placeholder="Concept description, feature list, price points or messages to show participants. Participants only know what you write here and in the project."
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="e-criteria">
                  Evaluation criteria <span className="font-normal text-muted-foreground">(one per line)</span>
                </Label>
                <Textarea id="e-criteria" rows={3} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>{usability ? "Tasks" : "Research questions"}</CardTitle>
              <CardDescription>
                {usability
                  ? "Each participant attempts every task in order, in the same browser session. Describe the goal, not the clicks."
                  : "Open-ended questions work best. Drag or use the arrows to reorder."}
              </CardDescription>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate(form.type)}>
                <Wand2 /> Template
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={suggest} disabled={!aiEnabled || busy !== null || usability}>
                {busy === "suggest" ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest with AI
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {rationale && <p className="rounded-md bg-indigo-50 px-3 py-2 text-xs text-indigo-900">AI rationale: {rationale}</p>}
            <QuestionList questions={questions} onChange={setQuestions} max={limits.maxQuestions} tasks={usability} />
            {usability && (
              <div className="flex items-center gap-3 pt-2">
                <Label htmlFor="e-steps" className="shrink-0">
                  Step limit per task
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
              <CardTitle>Website under test</CardTitle>
              <CardDescription>Participants start here, in an isolated browser limited to the authorized domains.</CardDescription>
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
                      Start logged in with the saved test login
                      <span className="block text-xs text-muted-foreground">
                        {project.has_session
                          ? "Each participant gets its own copy of the session. They all act as the same test account, so tasks can change that account's data."
                          : "No saved test login yet. Record one below."}
                      </span>
                    </span>
                  </label>
                  {form.use_test_session && !project.has_session && <TestSessionPanel projectId={project.id} />}
                </div>
              ) : (
                <p className="text-amber-800">
                  This project has no authorized test website yet.{" "}
                  <Link href={`/projects/${form.project_id}`} className="font-medium underline">
                    Set it on the project page.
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
            <CardTitle>Synthetic participants</CardTitle>
            <CardDescription>
              {form.participant_ids.length} of max {limits.maxParticipants} selected. Each one answers every question.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {personas.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This project has no synthetic users yet.{" "}
                <Link href={`/synthetic-users?project=${form.project_id}`} className="font-medium text-primary hover:underline">
                  Create some first.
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
              {validQuestions} question{validQuestions === 1 ? "" : "s"} × {form.participant_ids.length} participant
              {form.participant_ids.length === 1 ? "" : "s"} ={" "}
              <strong className="text-foreground">
                {validQuestions * form.participant_ids.length} {usability ? "task attempts in a real browser" : "simulated responses"}
              </strong>
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={busy !== null}>
              {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} Save draft
            </Button>
            <Button type="button" className="w-full" disabled={!canRun || busy !== null} onClick={() => save(true)}>
              {busy === "run" ? <Loader2 className="animate-spin" /> : <Play />} Save and start simulation
            </Button>
            {missingCriteria && <p className="text-xs text-amber-800">Every task needs a completion condition.</p>}
            {missingSite && <p className="text-xs text-amber-800">Set the project&apos;s test website to run a usability test.</p>}
            {missingSession && <p className="text-xs text-amber-800">Record a test login under “Website under test”, or untick “Start logged in”.</p>}
            {!aiEnabled && (
              <p className="text-xs text-amber-800">Simulations need Gemini. Set GEMINI_API_KEY on the server to enable them.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
