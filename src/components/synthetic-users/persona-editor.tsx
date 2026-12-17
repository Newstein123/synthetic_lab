"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, toastError } from "@/lib/api-client";
import { AVATAR_COLORS } from "@/lib/constants";
import type { PersonaLike } from "./persona-card";

const LIST_FIELDS = [
  ["goals", "Goals"],
  ["motivations", "Motivations"],
  ["preferences", "Preferences"],
  ["behavioral_traits", "Behavioral characteristics"],
  ["testing_objectives", "Testing objectives"],
] as const;

type ListField = (typeof LIST_FIELDS)[number][0];

export const EMPTY_PERSONA: PersonaLike = {
  name: "",
  archetype: "",
  avatar_color: AVATAR_COLORS[0],
  background: "",
  experience_level: "intermediate",
  technical_knowledge: "medium",
  patience: "medium",
  goals: [],
  motivations: [],
  preferences: [],
  behavioral_traits: [],
  testing_objectives: [],
  behavior_instructions: "",
  source: "manual",
  project_id: null,
};

interface EditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  persona: PersonaLike | null;
  projects: { id: string; name: string }[];
  defaultProjectId: string | null;
  geminiConfigured: boolean;
}

const toLists = (p: PersonaLike) =>
  Object.fromEntries(LIST_FIELDS.map(([k]) => [k, p[k].join("\n")])) as Record<ListField, string>;

export function PersonaEditor(props: EditorProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        {/* Mounted per opening so the form starts from the selected profile. */}
        {props.open && <PersonaEditorBody key={props.persona?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function PersonaEditorBody({ onOpenChange, persona, projects, defaultProjectId, geminiConfigured }: EditorProps) {
  const router = useRouter();
  const [form, setForm] = useState<PersonaLike>(() => persona ?? { ...EMPTY_PERSONA, project_id: defaultProjectId });
  const [lists, setLists] = useState<Record<ListField, string>>(() => toLists(form));
  const [saving, setSaving] = useState(false);
  const [refineText, setRefineText] = useState("");
  const [refining, setRefining] = useState(false);

  const set = <K extends keyof PersonaLike>(key: K, value: PersonaLike[K]) => setForm((f) => ({ ...f, [key]: value }));

  function collect() {
    const listValues = Object.fromEntries(
      LIST_FIELDS.map(([k]) => [
        k,
        (lists[k] ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      ]),
    ) as Record<ListField, string[]>;
    return { ...form, ...listValues };
  }

  async function refine() {
    if (!refineText.trim()) return;
    setRefining(true);
    try {
      const { profile } = await api<{ profile: PersonaLike }>("/api/ai/synthetic-users/customize", {
        method: "POST",
        body: { profile: collect(), instruction: refineText },
      });
      setForm((f) => ({ ...f, ...profile }));
      setLists(toLists(profile));
      toast.success("Profile refined — review the changes, then save");
    } catch (err) {
      toastError(err);
    } finally {
      setRefining(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const data = collect();
    const body = {
      project_id: data.project_id ?? null,
      name: data.name,
      archetype: data.archetype,
      avatar_color: data.avatar_color,
      background: data.background,
      experience_level: data.experience_level,
      technical_knowledge: data.technical_knowledge,
      patience: data.patience,
      goals: data.goals,
      motivations: data.motivations,
      preferences: data.preferences,
      behavioral_traits: data.behavioral_traits,
      testing_objectives: data.testing_objectives,
      behavior_instructions: data.behavior_instructions,
    };
    try {
      if (persona?.id) {
        await api(`/api/synthetic-users/${persona.id}`, { method: "PATCH", body });
        toast.success("Profile saved");
      } else {
        await api("/api/synthetic-users", { method: "POST", body: { ...body, source: "manual" } });
        toast.success("Synthetic user created");
      }
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{persona?.id ? `Edit ${persona.name}` : "Create synthetic user"}</DialogTitle>
        <DialogDescription>
          Behavior instructions and testing objectives are sent to the browser agent — make them specific so each
          profile behaves differently, not just looks different.
        </DialogDescription>
      </DialogHeader>
      {persona?.is_demo && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          This is a demo profile. Edits are saved, but it stays labeled as demo data.
        </p>
      )}
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="p-name">Name</Label>
            <Input id="p-name" required value={form.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-arch">Archetype</Label>
            <Input
              id="p-arch"
              required
              value={form.archetype}
              onChange={(e) => set("archetype", e.target.value)}
              placeholder="e.g. Beginner Freelancer"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-project">Project</Label>
            <NativeSelect
              id="p-project"
              value={form.project_id ?? ""}
              onChange={(e) => set("project_id", e.target.value || null)}
            >
              <option value="">Shared library (no project)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label>Avatar color</Label>
            <div className="flex flex-wrap gap-1.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => set("avatar_color", c)}
                  className="size-7 rounded-full ring-offset-2 data-[active=true]:ring-2 data-[active=true]:ring-primary"
                  data-active={form.avatar_color === c}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="p-exp">Experience level</Label>
            <NativeSelect
              id="p-exp"
              value={form.experience_level}
              onChange={(e) => set("experience_level", e.target.value as PersonaLike["experience_level"])}
            >
              <option value="novice">Novice</option>
              <option value="intermediate">Intermediate</option>
              <option value="expert">Expert</option>
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-tech">Technical knowledge</Label>
            <NativeSelect
              id="p-tech"
              value={form.technical_knowledge}
              onChange={(e) => set("technical_knowledge", e.target.value as PersonaLike["technical_knowledge"])}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-pat">Patience</Label>
            <NativeSelect
              id="p-pat"
              value={form.patience}
              onChange={(e) => set("patience", e.target.value as PersonaLike["patience"])}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </NativeSelect>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="p-bg">Background</Label>
          <Textarea id="p-bg" rows={3} value={form.background} onChange={(e) => set("background", e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {LIST_FIELDS.map(([key, label]) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={`p-${key}`}>
                {label} <span className="font-normal text-muted-foreground">(one per line)</span>
              </Label>
              <Textarea
                id={`p-${key}`}
                rows={3}
                value={lists[key] ?? ""}
                onChange={(e) => setLists((l) => ({ ...l, [key]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <Label htmlFor="p-instr">Behavior instructions for the browser agent</Label>
          <Textarea
            id="p-instr"
            rows={4}
            value={form.behavior_instructions}
            onChange={(e) => set("behavior_instructions", e.target.value)}
            placeholder="How should this user act? e.g. 'Avoid icon-only buttons. Give up after two failed attempts and note why.'"
          />
        </div>

        <div className="rounded-lg border border-dashed border-primary/30 bg-accent/40 p-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-primary">
            <Wand2 className="size-4" /> Refine with AI
          </div>
          {geminiConfigured ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={refineText}
                onChange={(e) => setRefineText(e.target.value)}
                placeholder="e.g. Make them more impatient and mobile-first"
                className="bg-background"
              />
              <Button type="button" variant="secondary" onClick={refine} disabled={refining || !refineText.trim()}>
                {refining ? <Loader2 className="animate-spin" /> : <Sparkles />} Refine
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Set GEMINI_API_KEY to enable AI customization.</p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} Save profile
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
