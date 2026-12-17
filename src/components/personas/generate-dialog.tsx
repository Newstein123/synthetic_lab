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
import { api, toastError } from "@/lib/api-client";
import type { PersonaProfile } from "@/lib/domain";
import { PersonaCard } from "./persona-card";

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
      toast.success(`Saved ${profiles.length} synthetic user${profiles.length === 1 ? "" : "s"}`);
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
          <Sparkles className="size-4 text-primary" /> Generate synthetic users
        </DialogTitle>
        <DialogDescription>
          The AI drafts distinct customer profiles. They are simulations, not real people. Review them before saving.
        </DialogDescription>
      </DialogHeader>

      {!aiEnabled ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Gemini is not configured.</strong> Add <code className="font-mono">GEMINI_API_KEY</code> to the server
          environment and restart to enable AI generation. You can still create profiles manually.
        </div>
      ) : drafts ? (
        <>
          {provider === "mock" && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              These drafts come from the deterministic mock provider (testing mode), not Gemini. They will be labelled as
              demo data.
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {drafts.map((d, i) => (
              <PersonaCard
                key={i}
                persona={{ ...d, source: "ai" }}
                warning={overlaps
                  .filter((o) => o.draft === i)
                  .map((o) => `Similar to ${o.existing}: ${o.reason}.`)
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
              <ArrowLeft /> Adjust inputs
            </Button>
            <Button onClick={save} disabled={busy || selected.size === 0}>
              {busy && <Loader2 className="animate-spin" />} Save {selected.size} profile{selected.size === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form onSubmit={generate} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="g-audience">Target audience</Label>
            <Input id="g-audience" required maxLength={1000} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. Freelancers and small service businesses" />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_140px]">
            <div className="space-y-2">
              <Label htmlFor="g-industry">Industry</Label>
              <Input id="g-industry" maxLength={200} value={industry} onChange={(e) => setIndustry(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-market">Market</Label>
              <Input id="g-market" maxLength={200} value={market} onChange={(e) => setMarket(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-count">Number of personas</Label>
              <Input id="g-count" type="number" min={1} max={8} value={count} onChange={(e) => setCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-context">Relevant product context</Label>
            <Textarea
              id="g-context"
              rows={3}
              maxLength={3000}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g. Include at least one very price-sensitive user and one who already uses accounting software"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? "Generating…" : `Generate ${count} persona${count === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </form>
      )}
    </>
  );
}
