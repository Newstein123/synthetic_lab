"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface QuestionDraft {
  key: string;
  text: string;
  /** Usability tasks only: the completion condition. */
  criteria: string;
}

let counter = 0;
/** Keys only need to be unique within the editor; pass a stable one for drafts created during render. */
export function newQuestion(text = "", key = `q-new-${++counter}`, criteria = ""): QuestionDraft {
  return { key, text, criteria };
}

export function QuestionList({
  questions,
  onChange,
  max,
  disabled,
  tasks,
}: {
  questions: QuestionDraft[];
  onChange: (q: QuestionDraft[]) => void;
  max: number;
  disabled?: boolean;
  /** Usability mode: items are tasks with a completion condition. */
  tasks?: boolean;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= questions.length || from === to) return;
    const next = [...questions];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      {questions.map((q, i) => (
        <div
          key={q.key}
          draggable={!disabled}
          onDragStart={() => setDragIndex(i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragIndex !== null) move(dragIndex, i);
            setDragIndex(null);
          }}
          onDragEnd={() => setDragIndex(null)}
          className={cn("flex items-start gap-2 rounded-lg border bg-card p-2", dragIndex === i && "opacity-60 ring-2 ring-primary/40")}
        >
          <div className="flex flex-col items-center gap-1 pt-2">
            <GripVertical className="size-4 cursor-grab text-muted-foreground" aria-hidden />
            <span className="text-xs font-semibold text-muted-foreground">Q{i + 1}</span>
          </div>
          <div className="flex-1 space-y-2">
            <Textarea
              aria-label={`${tasks ? "Task" : "Question"} ${i + 1}`}
              rows={2}
              maxLength={1000}
              value={q.text}
              disabled={disabled}
              onChange={(e) => onChange(questions.map((x, idx) => (idx === i ? { ...x, text: e.target.value } : x)))}
              className="min-h-0"
              placeholder={tasks ? "What should the participant try to do? e.g. Find out how much the product costs." : "Write an open-ended research question"}
            />
            {tasks && (
              <Input
                aria-label={`Completion condition ${i + 1}`}
                maxLength={500}
                value={q.criteria}
                disabled={disabled}
                onChange={(e) => onChange(questions.map((x, idx) => (idx === i ? { ...x, criteria: e.target.value } : x)))}
                placeholder="Completed when… e.g. a page showing plan prices is visible"
              />
            )}
          </div>
          <div className="flex flex-col">
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" disabled={disabled || i === 0} onClick={() => move(i, i - 1)}>
              <ArrowUp />
            </Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" disabled={disabled || i === questions.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown />
            </Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete ${tasks ? "task" : "question"} ${i + 1}`} disabled={disabled} onClick={() => onChange(questions.filter((_, idx) => idx !== i))}>
              <Trash2 className="text-destructive" />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={disabled || questions.length >= max} onClick={() => onChange([...questions, newQuestion()])}>
        <Plus /> Add {tasks ? "task" : "question"} {questions.length >= max && `(max ${max})`}
      </Button>
    </div>
  );
}
