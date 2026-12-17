"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, toastError } from "@/lib/api-client";
import { PRODUCT_STAGE_LABELS, PRODUCT_STAGES } from "@/lib/domain";

export interface ProjectValues {
  name: string;
  description: string;
  industry: string;
  target_market: string;
  target_audience: string;
  problem_statement: string;
  product_stage: (typeof PRODUCT_STAGES)[number];
  research_objectives: string[];
}

const EMPTY: ProjectValues = {
  name: "",
  description: "",
  industry: "",
  target_market: "",
  target_audience: "",
  problem_statement: "",
  product_stage: "idea",
  research_objectives: [],
};

export function ProjectForm({
  project,
  onSaved,
  onCancel,
}: {
  project?: ProjectValues & { id: string };
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ProjectValues>(project ?? EMPTY);
  const [objectives, setObjectives] = useState((project?.research_objectives ?? []).join("\n"));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof ProjectValues>(k: K, v: ProjectValues[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const body = {
      ...form,
      research_objectives: objectives
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      if (project) {
        await api(`/api/projects/${project.id}`, { method: "PATCH", body });
        toast.success("Project saved");
        onSaved?.();
        router.refresh();
      } else {
        const { project: created } = await api<{ project: { id: string } }>("/api/projects", { method: "POST", body });
        toast.success("Project created");
        router.push(`/projects/${created.id}`);
      }
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-name">Project name</Label>
          <Input id="pr-name" required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. InvoicePro" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-desc">Product description</Label>
          <Textarea
            id="pr-desc"
            rows={3}
            maxLength={4000}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="What does the product do, and for whom?"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-industry">Industry</Label>
          <Input id="pr-industry" maxLength={200} value={form.industry} onChange={(e) => set("industry", e.target.value)} placeholder="e.g. Financial software" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-market">Target market</Label>
          <Input id="pr-market" maxLength={200} value={form.target_market} onChange={(e) => set("target_market", e.target.value)} placeholder="e.g. Southeast Asia" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-audience">Target audience</Label>
          <Input
            id="pr-audience"
            maxLength={1000}
            value={form.target_audience}
            onChange={(e) => set("target_audience", e.target.value)}
            placeholder="e.g. Freelancers and small businesses"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-problem">Problem statement</Label>
          <Textarea
            id="pr-problem"
            rows={2}
            maxLength={4000}
            value={form.problem_statement}
            onChange={(e) => set("problem_statement", e.target.value)}
            placeholder="e.g. Freelancers struggle with complicated invoicing tools."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-stage">Product stage</Label>
          <NativeSelect id="pr-stage" value={form.product_stage} onChange={(e) => set("product_stage", e.target.value as ProjectValues["product_stage"])}>
            {PRODUCT_STAGES.map((s) => (
              <option key={s} value={s}>
                {PRODUCT_STAGE_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-obj">
            Research objectives <span className="font-normal text-muted-foreground">(one per line)</span>
          </Label>
          <Textarea
            id="pr-obj"
            rows={3}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder={"Understand how freelancers invoice today\nExplore attitudes to subscription pricing"}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {project ? "Save project" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
