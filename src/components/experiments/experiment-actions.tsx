"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, toastError } from "@/lib/api-client";

export function RunAgainButton({ experimentId, disabled, label = "Run again" }: { experimentId: string; disabled?: boolean; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={disabled || busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { run } = await api<{ run: { id: string } }>(`/api/experiments/${experimentId}/runs`, { method: "POST" });
          toast.success("Simulation started");
          router.push(`/runs/${run.id}`);
        } catch (err) {
          toastError(err);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Play />} {label}
    </Button>
  );
}

export function DuplicateButton({ experimentId }: { experimentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { experiment } = await api<{ experiment: { id: string } }>(`/api/experiments/${experimentId}/duplicate`, { method: "POST" });
          toast.success("Experiment duplicated. You can edit the copy.");
          router.push(`/experiments/${experiment.id}`);
        } catch (err) {
          toastError(err);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Copy />} Duplicate to edit
    </Button>
  );
}
