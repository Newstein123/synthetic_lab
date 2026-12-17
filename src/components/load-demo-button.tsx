"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, toastError } from "@/lib/api-client";

/** Seeds the labelled InvoicePro demo project for the current user. */
export function LoadDemoButton({ variant = "default" }: { variant?: "default" | "outline" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { project } = await api<{ project: { id: string } }>("/api/demo", { method: "POST" });
          toast.success("Demo project loaded. Everything in it is labelled as demo data.");
          router.push(`/projects/${project.id}`);
          router.refresh();
        } catch (err) {
          toastError(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <FlaskRound />} Load InvoicePro demo
    </Button>
  );
}
