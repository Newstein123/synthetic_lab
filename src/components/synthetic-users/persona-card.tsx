"use client";

import { Copy, MoreHorizontal, Pencil, Sparkles, Target, Trash2 } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SyntheticUserRow } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export type PersonaLike = Omit<SyntheticUserRow, "id" | "created_at" | "updated_at" | "is_demo" | "project_id"> &
  Partial<Pick<SyntheticUserRow, "id" | "is_demo" | "project_id">>;

const LEVEL_LABEL: Record<string, string> = {
  novice: "Novice",
  intermediate: "Intermediate",
  expert: "Expert",
};

export function Trait({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/70 px-2 py-1">
      <div className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-xs font-medium capitalize">{value}</div>
    </div>
  );
}

export function PersonaCard({
  persona,
  projectName,
  onEdit,
  onDuplicate,
  onDelete,
  selectable,
  selected,
  onToggle,
}: {
  persona: PersonaLike;
  projectName?: string;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
}) {
  return (
    <Card
      className={cn(
        "relative gap-4 p-5 transition-shadow hover:shadow-md",
        selectable && "cursor-pointer",
        selected && "ring-2 ring-primary",
      )}
      onClick={selectable ? onToggle : undefined}
    >
      <div className="absolute inset-x-0 top-0 h-1 rounded-t-xl" style={{ backgroundColor: persona.avatar_color }} />
      <div className="flex items-start gap-3">
        <PersonaAvatar name={persona.name} color={persona.avatar_color} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold">{persona.name}</h3>
          </div>
          <p className="truncate text-sm text-primary">{persona.archetype}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {persona.is_demo && <DemoBadge />}
            {persona.source === "ai_generated" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                <Sparkles className="size-3" /> AI generated
              </span>
            )}
            {projectName && <span className="text-[11px] text-muted-foreground">{projectName}</span>}
          </div>
        </div>
        {selectable ? (
          <input type="checkbox" checked={selected} readOnly className="mt-1 size-4 accent-[var(--primary)]" aria-label="Select profile" />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Profile actions" />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Pencil /> Edit profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Trait label="Experience" value={LEVEL_LABEL[persona.experience_level]} />
        <Trait label="Tech skill" value={persona.technical_knowledge} />
        <Trait label="Patience" value={persona.patience} />
      </div>

      <p className="line-clamp-3 text-sm text-muted-foreground">{persona.background}</p>

      {persona.goals.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Goals</div>
          <ul className="space-y-0.5 text-sm">
            {persona.goals.slice(0, 2).map((g) => (
              <li key={g} className="flex gap-1.5">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                <span className="line-clamp-1">{g}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {persona.behavioral_traits.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {persona.behavioral_traits.slice(0, 3).map((t) => (
            <span key={t} className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto rounded-lg border border-primary/15 bg-accent/50 p-3">
        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
          <Target className="size-3.5" /> Behavior instructions
        </div>
        <p className="line-clamp-3 text-xs leading-relaxed text-foreground/80">
          {persona.behavior_instructions || "No custom instructions."}
        </p>
      </div>

      {onEdit && !selectable && (
        <Button variant="outline" size="sm" onClick={onEdit} className="w-full">
          View & edit
        </Button>
      )}
    </Card>
  );
}
