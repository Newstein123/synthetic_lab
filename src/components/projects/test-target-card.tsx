"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { TestAccessPanel } from "./test-access-panel";
import { TestLoginsPanel, type TestSessionInfo } from "./test-logins-panel";

export interface TestTarget {
  test_url: string | null;
  test_allowed_domains: string[];
  test_authorized_at: string | null;
  test_authorization_note: string;
  test_access_token: string | null;
  test_auto_approve: boolean;
}

/** The website a project's usability tests may use, with explicit authorization. */
export function TestTargetCard({
  projectId,
  target,
  logins,
  egressIps,
}: {
  projectId: string;
  target: TestTarget;
  logins: TestSessionInfo[];
  egressIps: string[];
}) {
  const t = useMessages().projects.testTarget;
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const configured = Boolean(target.test_url && target.test_authorized_at);

  async function clear() {
    if (!window.confirm(t.removeConfirm)) return;
    try {
      await api(`/api/projects/${projectId}/test-target`, { method: "DELETE" });
      toast.success(t.removed);
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="size-4 text-muted-foreground" /> {t.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {configured ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="font-medium break-all">{target.test_url}</p>
                <p className="text-xs text-muted-foreground">{fmt(t.allowedDomains, { domains: target.test_allowed_domains.join(", ") })}</p>
                <p className="flex items-start gap-1.5 text-xs text-emerald-700">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                  {fmt(t.authorized, { date: formatDate(target.test_authorized_at, locale) })} {target.test_authorization_note}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/experiments/new?project=${projectId}&type=usability_test`} className={buttonVariants({ size: "sm" })}>
                  {t.newUsabilityTest}
                </Link>
                <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                  {t.change}
                </Button>
                <Button size="sm" variant="ghost" onClick={clear}>
                  {t.remove}
                </Button>
              </div>
            </div>
            <TestAccessPanel projectId={projectId} accessToken={target.test_access_token} autoApprove={target.test_auto_approve} egressIps={egressIps} />
            <div className="border-t pt-4">
              <TestLoginsPanel projectId={projectId} initial={logins} />
            </div>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              {t.intro}
            </p>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              {t.set}
            </Button>
          </>
        )}
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">{open && <TestTargetForm projectId={projectId} target={target} onDone={() => setOpen(false)} />}</DialogContent>
      </Dialog>
    </Card>
  );
}

function TestTargetForm({ projectId, target, onDone }: { projectId: string; target: TestTarget; onDone: () => void }) {
  const t = useMessages().projects.testTarget;
  const router = useRouter();
  const [url, setUrl] = useState(target.test_url ?? "");
  const [domains, setDomains] = useState(target.test_allowed_domains.join(", "));
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const hostOf = (u: string) => {
    try {
      return new URL(u).hostname;
    } catch {
      return "";
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const list = (domains.trim() ? domains : hostOf(url))
        .split(/[\s,]+/)
        .map((d) => d.trim())
        .filter(Boolean);
      const result = await api<{ warning: string | null }>(`/api/projects/${projectId}/test-target`, {
        method: "PUT",
        body: { test_url: url, test_allowed_domains: list, authorization_confirmed: confirmed },
      });
      if (result.warning) toast.warning(t.savedBlocked, { description: result.warning, duration: 12000 });
      else toast.success(t.saved);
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
        <DialogTitle>{t.title}</DialogTitle>
        <DialogDescription>
          {t.formDescription}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="tt-url">{t.startUrl}</Label>
        <Input id="tt-url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://staging.example.com" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="tt-domains">
          {t.domainsLabel} <span className="font-normal text-muted-foreground">{t.domainsHint}</span>
        </Label>
        <Input id="tt-domains" value={domains} onChange={(e) => setDomains(e.target.value)} placeholder={hostOf(url) || "example.com"} />
      </div>
      <label className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>
          {t.confirm}
        </span>
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={busy || !confirmed}>
          {busy && <Loader2 className="animate-spin" />} {t.save}
        </Button>
      </DialogFooter>
    </form>
  );
}
