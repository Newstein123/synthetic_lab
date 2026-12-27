"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { api, toastError } from "@/lib/api-client";

export function RunFlowButton({ flowId, disabled }: { flowId: string; disabled?: boolean }) {
  const t = useMessages().flows.detail;
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const { flowRun } = await api<{ flowRun: { id: string } }>(`/api/flows/${flowId}/runs`, { method: "POST" });
      router.push(`/flow-runs/${flowRun.id}`);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <Button onClick={run} disabled={busy || disabled}>
      {busy ? <Loader2 className="animate-spin" /> : <Play />} {busy ? t.starting : t.run}
    </Button>
  );
}
