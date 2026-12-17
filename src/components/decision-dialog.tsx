"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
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
import { DECISION_STATUS_LABELS, DECISION_STATUSES, PRIORITIES } from "@/lib/domain";

export interface DecisionDraft {
  id?: string;
  project_id: string;
  finding_id: string | null;
  title: string;
  description: string;
  next_step: string;
  priority: (typeof PRIORITIES)[number];
  status: (typeof DECISION_STATUSES)[number];
}

export function DecisionDialog({
  open,
  onOpenChange,
  draft,
  findingTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: DecisionDraft | null;
  findingTitle?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">{open && draft && <DecisionForm draft={draft} findingTitle={findingTitle} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function DecisionForm({ draft, findingTitle, onDone }: { draft: DecisionDraft; findingTitle?: string; onDone: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState(draft);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof DecisionDraft>(k: K, v: DecisionDraft[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { id, project_id, ...rest } = form;
      if (id) await api(`/api/decisions/${id}`, { method: "PATCH", body: rest });
      else await api("/api/decisions", { method: "POST", body: { project_id, ...rest } });
      toast.success(id ? "Decision saved" : "Decision added to the Decision Center");
      onDone();
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{form.id ? "Edit decision" : "Create decision"}</DialogTitle>
        <DialogDescription>
          {findingTitle ? <>Based on the finding &ldquo;{findingTitle}&rdquo;.</> : "Turn a research finding into a concrete next step."}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="d-title">Title</Label>
        <Input id="d-title" required maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Interview real freelancers" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="d-desc">Description</Label>
        <Textarea id="d-desc" rows={3} maxLength={4000} value={form.description} onChange={(e) => set("description", e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="d-next">Suggested next step</Label>
        <Input id="d-next" maxLength={1000} value={form.next_step} onChange={(e) => set("next_step", e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="d-priority">Priority</Label>
          <NativeSelect id="d-priority" value={form.priority} onChange={(e) => set("priority", e.target.value as DecisionDraft["priority"])}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p[0].toUpperCase() + p.slice(1)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="d-status">Status</Label>
          <NativeSelect id="d-status" value={form.status} onChange={(e) => set("status", e.target.value as DecisionDraft["status"])}>
            {DECISION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {DECISION_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Save decision
        </Button>
      </DialogFooter>
    </form>
  );
}
