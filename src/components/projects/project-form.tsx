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
import { useLocale, useMessages } from "@/i18n/client";
import { api, toastError } from "@/lib/api-client";
import { PRODUCT_STAGES, RESEARCH_LANGUAGES, type ResearchLanguage } from "@/lib/domain";

export interface ProjectValues {
  name: string;
  description: string;
  industry: string;
  target_market: string;
  target_audience: string;
  problem_statement: string;
  product_stage: (typeof PRODUCT_STAGES)[number];
  research_language: ResearchLanguage;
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
  research_language: "en",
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
  const messages = useMessages();
  const locale = useLocale();
  const t = messages.projects.form;
  const router = useRouter();
  const [form, setForm] = useState<ProjectValues>(project ?? { ...EMPTY, research_language: locale });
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
        toast.success(t.saved);
        onSaved?.();
        router.refresh();
      } else {
        const { project: created } = await api<{ project: { id: string } }>("/api/projects", { method: "POST", body });
        toast.success(t.createdToast);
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
          <Label htmlFor="pr-name">{t.name}</Label>
          <Input id="pr-name" required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t.namePlaceholder} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-desc">{t.description}</Label>
          <Textarea
            id="pr-desc"
            rows={3}
            maxLength={4000}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder={t.descriptionPlaceholder}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-industry">{t.industry}</Label>
          <Input id="pr-industry" maxLength={200} value={form.industry} onChange={(e) => set("industry", e.target.value)} placeholder={t.industryPlaceholder} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-market">{t.targetMarket}</Label>
          <Input id="pr-market" maxLength={200} value={form.target_market} onChange={(e) => set("target_market", e.target.value)} placeholder={t.targetMarketPlaceholder} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-audience">{t.targetAudience}</Label>
          <Input
            id="pr-audience"
            maxLength={1000}
            value={form.target_audience}
            onChange={(e) => set("target_audience", e.target.value)}
            placeholder={t.targetAudiencePlaceholder}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-problem">{t.problemStatement}</Label>
          <Textarea
            id="pr-problem"
            rows={2}
            maxLength={4000}
            value={form.problem_statement}
            onChange={(e) => set("problem_statement", e.target.value)}
            placeholder={t.problemStatementPlaceholder}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-stage">{t.productStage}</Label>
          <NativeSelect id="pr-stage" value={form.product_stage} onChange={(e) => set("product_stage", e.target.value as ProjectValues["product_stage"])}>
            {PRODUCT_STAGES.map((s) => (
              <option key={s} value={s}>
                {messages.domain.productStage[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-lang">{t.researchLanguage}</Label>
          <NativeSelect
            id="pr-lang"
            value={form.research_language}
            onChange={(e) => set("research_language", e.target.value as ResearchLanguage)}
          >
            {RESEARCH_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {messages.domain.researchLanguage[l]}
              </option>
            ))}
          </NativeSelect>
          <p className="text-xs text-muted-foreground">{t.researchLanguageHint}</p>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pr-obj">
            {t.objectives} <span className="font-normal text-muted-foreground">{t.onePerLine}</span>
          </Label>
          <Textarea
            id="pr-obj"
            rows={3}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder={t.objectivesPlaceholder}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {project ? t.save : t.create}
        </Button>
      </div>
    </form>
  );
}
