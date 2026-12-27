"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Copy, KeyRound, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";

const HEADER = "X-SyntheticLab-Access";

function CopyField({ label, value }: { label: string; value: string }) {
  const t = useMessages().projects.testAccess;
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t.copyFailed);
    }
  }
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground uppercase">{label}</p>
      <div className="flex items-center gap-1.5">
        <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs select-all">{value}</code>
        <Button type="button" size="icon-sm" variant="ghost" onClick={copy} aria-label={fmt(t.copy, { label })}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

/**
 * Letting the AI tester into a site the owner controls: a secret header (and fixed IP
 * addresses, when configured) to allow in bot protection, and pre-approved risky clicks.
 */
export function TestAccessPanel({
  projectId,
  accessToken,
  autoApprove,
  egressIps,
}: {
  projectId: string;
  accessToken: string | null;
  autoApprove: boolean;
  egressIps: string[];
}) {
  const t = useMessages().projects.testAccess;
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function update(body: { rotate_access_token?: true; auto_approve?: boolean }, done: string) {
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/test-target`, { method: "PATCH", body });
      toast.success(done);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      {/* Only needed for sites behind bot protection, so it starts folded. */}
      <details className="group rounded-lg border">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 p-3 font-medium [&::-webkit-details-marker]:hidden">
          <KeyRound className="size-3.5 text-muted-foreground" /> {t.title}
          <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-2 px-3 pb-3">
          <p className="text-xs text-muted-foreground">{t.intro}</p>
          {accessToken && (
            <>
              <CopyField label={t.headerName} value={HEADER} />
              <CopyField label={t.headerValue} value={accessToken} />
              <CopyField label={t.cloudflareRule} value={`any(http.request.headers["${HEADER.toLowerCase()}"][*] eq "${accessToken}")`} />
              <p className="text-xs text-muted-foreground">{t.cloudflareHint}</p>
            </>
          )}
          {egressIps.length > 0 && <CopyField label={t.ipAddresses} value={egressIps.join(", ")} />}
          <p className="text-xs text-muted-foreground">{t.staging}</p>
          {accessToken && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => window.confirm(t.rotateConfirm) && update({ rotate_access_token: true }, t.rotated)}
            >
              <RefreshCw /> {t.rotate}
            </Button>
          )}
        </div>
      </details>

      <label className="flex items-start gap-2 rounded-lg border p-3">
        <input
          id={`auto-approve-${projectId}`}
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={autoApprove}
          disabled={busy}
          onChange={(e) => update({ auto_approve: e.target.checked }, e.target.checked ? t.autoApproveOn : t.autoApproveOff)}
        />
        <span className="space-y-0.5">
          <span className="block font-medium">{t.autoApprove}</span>
          <span className="block text-xs text-muted-foreground">{t.autoApproveHint}</span>
        </span>
      </label>
    </div>
  );
}
