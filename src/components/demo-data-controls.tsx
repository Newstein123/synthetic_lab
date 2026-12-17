"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { LoadDemoButton } from "@/components/load-demo-button";
import { Button } from "@/components/ui/button";
import { api, toastError } from "@/lib/api-client";

export function DemoDataControls({ loaded }: { loaded: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!loaded) return <LoadDemoButton />;
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("Remove the demo project and everything in it?")) return;
        setBusy(true);
        try {
          await api("/api/demo", { method: "DELETE" });
          toast.success("Demo data removed");
          router.refresh();
        } catch (err) {
          toastError(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />} Remove demo data
    </Button>
  );
}
