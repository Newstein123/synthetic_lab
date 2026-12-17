"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Globe, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, toastError } from "@/lib/api-client";
import type { ApplicationRow, SyntheticUserRow, TestScenarioRow, TestTaskRow } from "@/lib/db/types";
import { cn } from "@/lib/utils";
import { newTaskDraft, TaskListEditor, type TaskDraft } from "./task-list-editor";

interface ProjectOption {
  id: string;
  name: string;
  description: string;
  application: ApplicationRow | null;
}

export function ScenarioBuilder({
  projects,
  syntheticUsers,
  scenario,
  tasks: initialTasks = [],
  assignedIds = [],
  defaultProjectId,
  geminiConfigured,
}: {
  projects: ProjectOption[];
  syntheticUsers: SyntheticUserRow[];
  scenario?: TestScenarioRow;
  tasks?: TestTaskRow[];
  assignedIds?: string[];
  defaultProjectId?: string;
  geminiConfigured: boolean;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(scenario?.project_id ?? defaultProjectId ?? projects[0]?.id ?? "");
  const [name, setName] = useState(scenario?.name ?? "");
  const [objective, setObjective] = useState(scenario?.objective ?? "");
  const [maxSteps, setMaxSteps] = useState(scenario?.max_steps_per_task ?? 15);
  const [assigned, setAssigned] = useState<Set<string>>(new Set(assignedIds));
  const [tasks, setTasks] = useState<TaskDraft[]>(() =>
    initialTasks.length
      ? initialTasks.map((t) =>
          newTaskDraft({ id: t.id, title: t.title, instructions: t.instructions, success_criteria: t.success_criteria }, t.id),
        )
      : [newTaskDraft({}, "initial")],
  );
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const project = projects.find((p) => p.id === projectId);
  const candidates = useMemo(
    () => syntheticUsers.filter((u) => u.project_id === projectId || u.project_id === null),
    [syntheticUsers, projectId],
  );

  async function suggestTasks() {
    if (!project) return;
    setSuggesting(true);
    try {
      const { tasks: suggested } = await api<{ tasks: Omit<TaskDraft, "key">[] }>("/api/ai/tasks/generate", {
        method: "POST",
        body: { project_id: project.id, objective, existing_tasks: tasks.map((t) => t.title).filter(Boolean), count: 4 },
      });
      setTasks((current) => [...current.filter((t) => t.title.trim()), ...suggested.map((t) => newTaskDraft(t))].slice(0, 10));
      toast.success(`Added ${suggested.length} suggested tasks — review and edit them`);
    } catch (err) {
      toastError(err);
    } finally {
      setSuggesting(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cleanTasks = tasks.filter((t) => t.title.trim());
    if (!cleanTasks.length) {
      toast.error("Add at least one task");
      return;
    }
    setSaving(true);
    const body = {
      name,
      objective,
      max_steps_per_task: maxSteps,
      synthetic_user_ids: [...assigned],
      tasks: cleanTasks.map(({ id, title, instructions, success_criteria }) => ({ id, title, instructions, success_criteria })),
    };
    try {
      if (scenario) {
        await api(`/api/scenarios/${scenario.id}`, { method: "PATCH", body });
        toast.success("Scenario saved");
        router.refresh();
      } else {
        const created = await api<TestScenarioRow>("/api/scenarios", {
          method: "POST",
          body: { ...body, project_id: projectId },
        });
        toast.success("Scenario created");
        router.push(`/scenarios/${created.id}`);
      }
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Scenario</CardTitle>
          <CardDescription>What are you trying to learn from this test?</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="s-name">Scenario name</Label>
              <Input id="s-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="First-run onboarding" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-project">Project</Label>
              <NativeSelect id="s-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={Boolean(scenario)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-obj">Testing objective</Label>
            <Textarea
              id="s-obj"
              rows={2}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="e.g. Can new users create and send their first invoice without help?"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-[1fr_200px]">
            <div className="space-y-2">
              <Label>Target website</Label>
              <div className="flex h-8 items-center gap-2 rounded-lg border bg-muted/50 px-2.5 text-sm">
                <Globe className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{project?.application?.base_url ?? "No website connected to this project"}</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-steps">Max steps per task</Label>
              <Input
                id="s-steps"
                type="number"
                min={3}
                max={40}
                value={maxSteps}
                onChange={(e) => setMaxSteps(Math.max(3, Math.min(40, Number(e.target.value) || 15)))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assigned synthetic users</CardTitle>
          <CardDescription>Each assigned user runs every task in an isolated browser session.</CardDescription>
        </CardHeader>
        <CardContent>
          {candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No synthetic users for this project yet. Create some in the Synthetic User Studio.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {candidates.map((u) => {
                const on = assigned.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setAssigned((s) => {
                        const next = new Set(s);
                        if (on) next.delete(u.id);
                        else next.add(u.id);
                        return next;
                      })
                    }
                    className={cn(
                      "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                      on ? "border-primary bg-accent/60" : "hover:bg-muted/60",
                    )}
                    aria-pressed={on}
                  >
                    <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {u.name}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {u.archetype}
                        {u.is_demo && " · demo profile"}
                      </div>
                    </div>
                    <div
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border",
                        on && "border-primary bg-primary text-white",
                      )}
                    >
                      {on && <Check className="size-3" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle>Testing tasks</CardTitle>
            <CardDescription>Tasks run in order within the same browser session. Drag or use arrows to reorder.</CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={suggestTasks}
            disabled={!geminiConfigured || suggesting || !project}
            title={geminiConfigured ? undefined : "Set GEMINI_API_KEY to enable"}
          >
            {suggesting ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest tasks
          </Button>
        </CardHeader>
        <CardContent>
          <TaskListEditor tasks={tasks} onChange={setTasks} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={saving || !projectId}>
          {saving && <Loader2 className="animate-spin" />}
          {scenario ? "Save scenario" : "Create scenario"}
        </Button>
      </div>
    </form>
  );
}
