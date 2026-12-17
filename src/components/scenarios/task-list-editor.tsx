"use client";

import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface TaskDraft {
  key: string;
  id?: string;
  title: string;
  instructions: string;
  success_criteria: string;
}

/** Pass a stable key for drafts created during render (SSR); new rows can use a random one. */
export function newTaskDraft(partial: Partial<TaskDraft> = {}, key: string = crypto.randomUUID()): TaskDraft {
  return { key, title: "", instructions: "", success_criteria: "", ...partial };
}

export function TaskListEditor({
  tasks,
  onChange,
  max = 10,
}: {
  tasks: TaskDraft[];
  onChange: (tasks: TaskDraft[]) => void;
  max?: number;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const update = (i: number, patch: Partial<TaskDraft>) =>
    onChange(tasks.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= tasks.length || from === to) return;
    const next = [...tasks];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {tasks.map((task, i) => (
        <div
          key={task.key}
          draggable
          onDragStart={() => setDragIndex(i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragIndex !== null) move(dragIndex, i);
            setDragIndex(null);
          }}
          onDragEnd={() => setDragIndex(null)}
          className={cn(
            "rounded-xl border bg-card p-4 transition-shadow",
            dragIndex === i && "opacity-60 ring-2 ring-primary/40",
          )}
        >
          <div className="flex items-start gap-3">
            <div className="flex flex-col items-center gap-1 pt-1">
              <GripVertical className="size-4 cursor-grab text-muted-foreground" aria-hidden />
              <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
                {i + 1}
              </span>
            </div>
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor={`t-title-${task.key}`} className="sr-only">
                  Task title
                </Label>
                <Input
                  id={`t-title-${task.key}`}
                  value={task.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                  placeholder="Task title, e.g. Create an invoice"
                  className="font-medium"
                  required
                />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`t-instr-${task.key}`} className="text-xs text-muted-foreground">
                    Instructions given to the synthetic user
                  </Label>
                  <Textarea
                    id={`t-instr-${task.key}`}
                    rows={2}
                    value={task.instructions}
                    onChange={(e) => update(i, { instructions: e.target.value })}
                    placeholder="What should they try to do? Avoid revealing exact UI paths."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`t-done-${task.key}`} className="text-xs text-muted-foreground">
                    Expected completion condition
                  </Label>
                  <Textarea
                    id={`t-done-${task.key}`}
                    rows={2}
                    value={task.success_criteria}
                    onChange={(e) => update(i, { success_criteria: e.target.value })}
                    placeholder="Observable state that proves success, e.g. 'Detail page shows an INV- number'"
                    required
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Move task up">
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => move(i, i + 1)}
                disabled={i === tasks.length - 1}
                aria-label="Move task down"
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => onChange(tasks.filter((_, idx) => idx !== i))}
                aria-label="Delete task"
              >
                <Trash2 className="text-destructive" />
              </Button>
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed"
        disabled={tasks.length >= max}
        onClick={() => onChange([...tasks, newTaskDraft()])}
      >
        <Plus /> Add task {tasks.length >= max && `(max ${max})`}
      </Button>
    </div>
  );
}
