"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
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
import { PersonaCard, type PersonaLike } from "./persona-card";

interface GenerateProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: { id: string; name: string; description: string }[];
  defaultProjectId: string | null;
  geminiConfigured: boolean;
}

export function GenerateDialog(props: GenerateProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        {props.open && <GenerateBody {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function GenerateBody({ onOpenChange, projects, defaultProjectId, geminiConfigured }: GenerateProps) {
  const router = useRouter();
  const initialProject = defaultProjectId ?? projects[0]?.id ?? "";
  const [projectId, setProjectId] = useState(initialProject);
  const [audience, setAudience] = useState("");
  const [product, setProduct] = useState(() => projects.find((p) => p.id === initialProject)?.description ?? "");
  const [traits, setTraits] = useState("");
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<PersonaLike[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { profiles } = await api<{ profiles: PersonaLike[] }>("/api/ai/synthetic-users/generate", {
        method: "POST",
        body: { target_audience: audience, product_description: product, characteristics: traits, count },
      });
      setDrafts(profiles);
      setSelected(new Set(profiles.map((_, i) => i)));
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
      const profiles = drafts
        .filter((_, i) => selected.has(i))
        .map((d) => ({ ...d, project_id: projectId || null, source: "ai_generated" }));
      await api("/api/synthetic-users", { method: "POST", body: { profiles } });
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
          Gemini drafts distinct profiles — each with its own behavior instructions and testing objectives. Review
          before saving.
        </DialogDescription>
      </DialogHeader>

      {!geminiConfigured ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Gemini is not configured.</strong> Add <code className="font-mono">GEMINI_API_KEY</code> to{" "}
          <code className="font-mono">.env.local</code> and restart the server to enable AI generation. You can still
          create profiles manually.
        </div>
      ) : drafts ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {drafts.map((d, i) => (
              <PersonaCard
                key={i}
                persona={d}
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
              {busy && <Loader2 className="animate-spin" />} Save {selected.size} profile
              {selected.size === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form onSubmit={generate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <div className="space-y-2">
              <Label htmlFor="g-project">Project</Label>
              <NativeSelect
                id="g-project"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  const desc = projects.find((p) => p.id === e.target.value)?.description;
                  if (desc) setProduct(desc);
                }}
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
              <Label htmlFor="g-count">Number of users</Label>
              <Input
                id="g-count"
                type="number"
                min={1}
                max={6}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-audience">Target audience</Label>
            <Input
              id="g-audience"
              required
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="e.g. Freelancers and owners of small service businesses"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-product">Product description</Label>
            <Textarea
              id="g-product"
              required
              rows={3}
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              placeholder="What does the product do?"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-traits">Intended user characteristics</Label>
            <Textarea
              id="g-traits"
              rows={3}
              value={traits}
              onChange={(e) => setTraits(e.target.value)}
              placeholder="e.g. Mix of novices and experts, at least one price-sensitive user, one accessibility-focused user"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? "Generating…" : `Generate ${count} profile${count === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </form>
      )}
    </>
  );
}
