"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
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
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import type { PersonaProfile } from "@/lib/domain";
import { PersonaCard, similarityReason } from "./persona-card";

interface GenerateProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: { id: string; target_audience: string; industry: string; target_market: string };
  aiEnabled: boolean;
}

type Overlap = { draft: number; existing: string; reason: string };

export function GenerateDialog(props: GenerateProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        {props.open && <GenerateBody {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function GenerateBody({ onOpenChange, project, aiEnabled }: GenerateProps) {
  const messages = useMessages();
  const t = messages.personas;
  const router = useRouter();
  const [audience, setAudience] = useState(project.target_audience);
  const [industry, setIndustry] = useState(project.industry);
  const [market, setMarket] = useState(project.target_market);
  const [context, setContext] = useState("");
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<PersonaProfile[] | null>(null);
  const [overlaps, setOverlaps] = useState<Overlap[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [provider, setProvider] = useState<string | null>(null);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ drafts: PersonaProfile[]; overlaps: Overlap[]; provider: string }>("/api/ai/personas/generate", {
        method: "POST",
        body: { project_id: project.id, target_audience: audience, industry, market, context, count },
      });
      setDrafts(res.drafts);
      setOverlaps(res.overlaps);
      setProvider(res.provider);
      setSelected(new Set(res.drafts.map((_, i) => i)));
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!drafts) return;
    setBusy(true);
    try {
      const profiles = drafts.filter((_, i) => selected.has(i));
      await api("/api/synthetic-users", { method: "POST", body: { project_id: project.id, profiles, source: "ai" } });
      toast.success(plural(t.savedCount, profiles.length));
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" /> {t.generateTitle}
        </DialogTitle>
        <DialogDescription>
          {t.generateDescription}
        </DialogDescription>
      </DialogHeader>

      {!aiEnabled ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>{t.geminiNotConfigured}</strong> {t.geminiNotConfiguredBefore} <code className="font-mono">GEMINI_API_KEY</code>{" "}
          {t.geminiNotConfiguredAfter}
        </div>
      ) : drafts ? (
        <>
          {provider === "mock" && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {t.mockProviderNotice}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {drafts.map((d, i) => (
              <PersonaCard
                key={i}
                persona={{ ...d, source: "ai" }}
                warning={overlaps
                  .filter((o) => o.draft === i)
                  .map((o) => fmt(t.similarToDraft, { name: o.existing, reason: similarityReason(t, o.reason) }))
                  .join(" ")}
                selectable
                selected={selected.has(i)}
                onToggle={() =>
                  setSelected((s) => {
                    const next = new Set(s);
                    if (next.has(i)) next.delete(i);
                    else next.add(i);
                    return next;
                  })
                }
              />
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDrafts(null)}>
              <ArrowLeft /> {t.adjustInputs}
            </Button>
            <Button onClick={save} disabled={busy || selected.size === 0}>
              {busy && <Loader2 className="animate-spin" />} {plural(t.saveProfiles, selected.size)}
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form onSubmit={generate} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="g-audience">{t.targetAudience}</Label>
            <Input id="g-audience" required maxLength={1000} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder={t.targetAudiencePlaceholder} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_140px]">
            <div className="space-y-2">
              <Label htmlFor="g-industry">{t.industry}</Label>
              <Input id="g-industry" maxLength={200} value={industry} onChange={(e) => setIndustry(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-market">{t.market}</Label>
              <Input id="g-market" maxLength={200} value={market} onChange={(e) => setMarket(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-count">{t.numberOfPersonas}</Label>
              <Input id="g-count" type="number" min={1} max={8} value={count} onChange={(e) => setCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-context">{t.productContext}</Label>
            <Textarea
              id="g-context"
              rows={3}
              maxLength={3000}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder={t.productContextPlaceholder}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {messages.common.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? t.generating : plural(t.generateCount, count)}
            </Button>
          </DialogFooter>
        </form>
      )}
    </>
  );
}
