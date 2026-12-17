"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { History, Loader2, RefreshCw } from "lucide-react";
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
import { EXPERIENCE_LEVELS, LEVELS, type PersonaProfile } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { PersonaLike } from "./persona-card";

const LIST_FIELDS = [
  ["goals", "Goals"],
  ["motivations", "Motivations"],
  ["pain_points", "Pain points"],
  ["preferences", "Preferences"],
  ["decision_factors", "Decision factors"],
  ["behavioral_traits", "Behavioral characteristics"],
] as const;
type ListField = (typeof LIST_FIELDS)[number][0];

export const EMPTY_PERSONA: PersonaProfile = {
  name: "",
  occupation: "",
  age_range: null,
  experience_level: "intermediate",
  technical_knowledge: "medium",
  budget_sensitivity: "medium",
  background: "",
  goals: [],
  motivations: [],
  pain_points: [],
  preferences: [],
  decision_factors: [],
  behavioral_traits: [],
};

const toLists = (p: PersonaProfile) =>
  Object.fromEntries(LIST_FIELDS.map(([k]) => [k, p[k].join("\n")])) as Record<ListField, string>;

interface EditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  persona: PersonaLike | null;
  projectId: string;
  aiEnabled: boolean;
}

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

type Snapshot = { id: string; version: number; created_at: string };

function PersonaEditorBody({ onOpenChange, persona, projectId, aiEnabled }: EditorProps) {
  const router = useRouter();
  const [form, setForm] = useState<PersonaProfile>(() => (persona ? { ...EMPTY_PERSONA, ...persona } : EMPTY_PERSONA));
  const [lists, setLists] = useState<Record<ListField, string>>(() => toLists(form));
  const [saving, setSaving] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [regenerated, setRegenerated] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);

  useEffect(() => {
    if (!persona?.id) return;
    let cancelled = false;
    api<{ snapshots: Snapshot[] }>(`/api/synthetic-users/${persona.id}`)
      .then((d) => !cancelled && setSnapshots(d.snapshots))
      .catch(() => !cancelled && setSnapshots([]));
    return () => {
      cancelled = true;
    };
  }, [persona?.id]);

  const set = <K extends keyof PersonaProfile>(key: K, value: PersonaProfile[K]) => setForm((f) => ({ ...f, [key]: value }));

  function collect(): PersonaProfile {
    const listValues = Object.fromEntries(
      LIST_FIELDS.map(([k]) => [
        k,
        (lists[k] ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      ]),
    ) as Record<ListField, string[]>;
    return { ...form, age_range: form.age_range?.trim() || null, ...listValues };
  }

  async function regenerate() {
    if (!persona?.id) return;
    setRegenerating(true);
    try {
      const { draft } = await api<{ draft: PersonaProfile }>(`/api/synthetic-users/${persona.id}/regenerate`, {
        method: "POST",
        body: { instruction },
      });
      setForm(draft);
      setLists(toLists(draft));
      setRegenerated(true);
      toast.info("Draft regenerated. Review it, then save to create a new version.");
    } catch (err) {
      toastError(err);
    } finally {
      setRegenerating(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const profile = collect();
    try {
      if (persona?.id) {
        await api(`/api/synthetic-users/${persona.id}`, { method: "PATCH", body: profile });
        toast.success("Profile saved");
      } else {
        await api("/api/synthetic-users", { method: "POST", body: { project_id: projectId, profiles: [profile], source: "manual" } });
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
          {persona?.id
            ? `Saving changes creates version ${(persona.version ?? 1) + 1}. Past simulations keep the version they used.`
            : "Give each profile distinct motivations, constraints and preferences, not just a different name."}
        </DialogDescription>
      </DialogHeader>
      {regenerated && (
        <p className="rounded-md bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
          This form now contains an AI-regenerated draft. Nothing has been saved yet: review the changes and save to keep
          them, or cancel to discard.
        </p>
      )}
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="p-name">Name or identifier</Label>
            <Input id="p-name" required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-occ">Occupation</Label>
            <Input id="p-occ" maxLength={200} value={form.occupation} onChange={(e) => set("occupation", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-age">
              Age range <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input id="p-age" maxLength={40} value={form.age_range ?? ""} onChange={(e) => set("age_range", e.target.value)} placeholder="e.g. 25-34" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="p-exp">Experience level</Label>
            <NativeSelect id="p-exp" value={form.experience_level} onChange={(e) => set("experience_level", e.target.value as PersonaProfile["experience_level"])}>
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l} value={l} className="capitalize">
                  {l[0].toUpperCase() + l.slice(1)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-tech">Technical knowledge</Label>
            <NativeSelect id="p-tech" value={form.technical_knowledge} onChange={(e) => set("technical_knowledge", e.target.value as PersonaProfile["technical_knowledge"])}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l[0].toUpperCase() + l.slice(1)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-budget">Budget sensitivity</Label>
            <NativeSelect id="p-budget" value={form.budget_sensitivity} onChange={(e) => set("budget_sensitivity", e.target.value as PersonaProfile["budget_sensitivity"])}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l[0].toUpperCase() + l.slice(1)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="p-bg">Background</Label>
          <Textarea id="p-bg" rows={3} maxLength={4000} value={form.background} onChange={(e) => set("background", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {LIST_FIELDS.map(([key, label]) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={`p-${key}`}>
                {label} <span className="font-normal text-muted-foreground">(one per line)</span>
              </Label>
              <Textarea id={`p-${key}`} rows={3} value={lists[key] ?? ""} onChange={(e) => setLists((l) => ({ ...l, [key]: e.target.value }))} />
            </div>
          ))}
        </div>

        {persona?.id && (
          <div className="space-y-3 rounded-lg border border-dashed p-4">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <RefreshCw className="size-4 text-primary" /> Regenerate this profile
            </div>
            {aiEnabled ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Creates a draft from the current profile. You review it before anything is saved.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={1000} placeholder="Optional: e.g. make them more price-conscious" />
                  <Button type="button" variant="secondary" onClick={regenerate} disabled={regenerating}>
                    {regenerating ? <Loader2 className="animate-spin" /> : <RefreshCw />} Regenerate draft
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Set GEMINI_API_KEY on the server to enable regeneration.</p>
            )}
          </div>
        )}

        {persona?.id && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <History className="size-4 text-muted-foreground" /> Versions used in simulations
            </div>
            {snapshots === null ? (
              <p className="text-xs text-muted-foreground">Loading…</p>
            ) : snapshots.length === 0 ? (
              <p className="text-xs text-muted-foreground">Not used in a simulation yet.</p>
            ) : (
              <ul className="flex flex-wrap gap-2 text-xs">
                {snapshots.map((s) => (
                  <li key={s.id} className="rounded-md bg-muted px-2 py-1">
                    v{s.version} · frozen {formatDate(s.created_at)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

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
