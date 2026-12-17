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
import { api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { TestSessionPanel, type TestSessionInfo } from "./test-session-panel";

export interface TestTarget {
  test_url: string | null;
  test_allowed_domains: string[];
  test_authorized_at: string | null;
  test_authorization_note: string;
}

/** The website a project's usability tests may use, with explicit authorization. */
export function TestTargetCard({
  projectId,
  target,
  session,
}: {
  projectId: string;
  target: TestTarget;
  session: TestSessionInfo | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const configured = Boolean(target.test_url && target.test_authorized_at);

  async function clear() {
    if (!window.confirm("Remove the test website? Usability tests can't run until one is set again.")) return;
    try {
      await api(`/api/projects/${projectId}/test-target`, { method: "DELETE" });
      toast.success("Test website removed");
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="size-4 text-muted-foreground" /> Website for usability tests
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {configured ? (
          <>
            <p className="font-medium break-all">{target.test_url}</p>
            <p className="text-xs text-muted-foreground">Allowed domains: {target.test_allowed_domains.join(", ")}</p>
            <p className="flex items-start gap-1.5 text-xs text-emerald-700">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
              Authorization confirmed {formatDate(target.test_authorized_at)}. {target.test_authorization_note}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/experiments/new?project=${projectId}&type=usability_test`} className={buttonVariants({ size: "sm" })}>
                New usability test
              </Link>
              <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                Change
              </Button>
              <Button size="sm" variant="ghost" onClick={clear}>
                Remove
              </Button>
            </div>
            <TestSessionPanel projectId={projectId} initial={session} />
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              Synthetic participants can use your real website in an isolated browser. Only websites you are authorized to
              test can be used.
            </p>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              Set test website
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
      await api(`/api/projects/${projectId}/test-target`, {
        method: "PUT",
        body: { test_url: url, test_allowed_domains: list, authorization_confirmed: confirmed },
      });
      toast.success("Test website saved");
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
        <DialogTitle>Website for usability tests</DialogTitle>
        <DialogDescription>
          The browser can only visit these domains. Private networks and cloud metadata addresses are always blocked, and
          every redirect is checked.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="tt-url">Start URL</Label>
        <Input id="tt-url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://staging.example.com" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="tt-domains">
          Allowed domains <span className="font-normal text-muted-foreground">(comma separated; subdomains included)</span>
        </Label>
        <Input id="tt-domains" value={domains} onChange={(e) => setDomains(e.target.value)} placeholder={hostOf(url) || "example.com"} />
      </div>
      <label className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>
          I confirm I own this website or have permission to run automated tests against it. Tests use synthetic
          identities only, never real customer credentials.
        </span>
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !confirmed}>
          {busy && <Loader2 className="animate-spin" />} Save website
        </Button>
      </DialogFooter>
    </form>
  );
}
