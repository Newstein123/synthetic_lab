"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Radar, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api-client";

interface CheckResult {
  ok: boolean;
  final_url?: string;
  title?: string;
  status?: number | null;
  screenshot?: string;
  blocked_requests?: string[];
  error?: string;
}

/** Opens the site in a real, guarded Playwright session and shows what the browser saw. */
export function SiteCheckButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function run() {
    setOpen(true);
    setBusy(true);
    setResult(null);
    try {
      setResult(await api<CheckResult>(`/api/projects/${projectId}/site-check`, { method: "POST" }));
    } catch (err) {
      setResult({ ok: false, error: err instanceof ApiError ? err.message : "Check failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={run} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Radar />} Check connection
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Website connection check</DialogTitle>
            <DialogDescription>A real headless Chromium session, with the same network guard used for test runs.</DialogDescription>
          </DialogHeader>
          {busy && (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Launching browser…
            </div>
          )}
          {result && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 font-medium">
                {result.ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-red-600" />}
                {result.ok ? `Loaded “${result.title || "untitled"}”` : result.error}
              </div>
              {result.final_url && <p className="break-all text-xs text-muted-foreground">Final URL: {result.final_url} (HTTP {result.status ?? "?"})</p>}
              {result.blocked_requests && result.blocked_requests.length > 0 && (
                <p className="text-xs text-amber-700">Blocked {result.blocked_requests.length} request(s) by policy: {result.blocked_requests.slice(0, 3).join(", ")}</p>
              )}
              {result.screenshot && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={result.screenshot} alt="Screenshot captured by the browser" className="w-full rounded-lg border" />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
