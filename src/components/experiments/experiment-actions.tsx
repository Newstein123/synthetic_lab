"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { api, toastError } from "@/lib/api-client";

export function RunAgainButton({ experimentId, disabled, label }: { experimentId: string; disabled?: boolean; label?: string }) {
  const t = useMessages().experiments;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={disabled || busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { run } = await api<{ run: { id: string } }>(`/api/experiments/${experimentId}/runs`, { method: "POST" });
          toast.success(t.simulationStarted);
          router.push(`/runs/${run.id}`);
        } catch (err) {
          toastError(err);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Play />} {label ?? t.runAgain}
    </Button>
  );
}

export function DuplicateButton({ experimentId }: { experimentId: string }) {
  const t = useMessages().experiments;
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
          toast.success(t.duplicated);
          router.push(`/experiments/${experiment.id}`);
        } catch (err) {
          toastError(err);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Copy />} {t.duplicateToEdit}
    </Button>
  );
}
