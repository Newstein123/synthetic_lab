"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, toastError } from "@/lib/api-client";
import type { ApplicationRow, ProjectRow } from "@/lib/db/types";

export function ProjectForm({
  project,
  application,
  onSaved,
}: {
  project?: ProjectRow;
  application?: ApplicationRow | null;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const editing = Boolean(project);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: project?.name ?? "",
    description: project?.description ?? "",
    appName: application?.name ?? "Web app",
    baseUrl: application?.base_url ?? "",
    allowedDomains: application?.allowed_domains.join(", ") ?? "",
    notes: application?.test_account_notes ?? "",
    authorizedBy: application?.authorized_by ?? "",
    authorized: application?.authorization_confirmed ?? false,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  let derivedHost = "";
  try {
    derivedHost = form.baseUrl ? new URL(form.baseUrl).hostname : "";
  } catch {}

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.authorized) {
      toast.error("Confirm that you are authorized to test this website.");
      return;
    }
    setSaving(true);
    const domains = form.allowedDomains
      .split(/[,\s]+/)
      .map((d) => d.trim())
      .filter(Boolean);
    const body = {
      name: form.name,
      description: form.description,
      application: {
        name: form.appName || "Web app",
        base_url: form.baseUrl,
        allowed_domains: domains.length ? domains : undefined,
        authorization_confirmed: true,
        authorized_by: form.authorizedBy,
        test_account_notes: form.notes,
      },
    };
    try {
      if (editing) {
        await api(`/api/projects/${project!.id}`, { method: "PATCH", body });
        toast.success("Project updated");
        onSaved?.();
        router.refresh();
      } else {
        const created = await api<ProjectRow>("/api/projects", { method: "POST", body });
        toast.success("Project created");
        router.push(`/projects/${created.id}`);
      }
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  const fields = (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Project name</Label>
          <Input id="name" required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="InvoicePro" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="appName">Website label</Label>
          <Input id="appName" value={form.appName} onChange={(e) => set("appName", e.target.value)} placeholder="Production web app" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          rows={3}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What does the product do and who is it for? This context helps generate realistic synthetic users."
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="baseUrl">Website URL</Label>
          <Input
            id="baseUrl"
            type="url"
            required
            value={form.baseUrl}
            onChange={(e) => set("baseUrl", e.target.value)}
            placeholder="https://staging.example.com"
          />
          <p className="text-xs text-muted-foreground">Prefer a staging environment. Private network addresses are blocked.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="domains">Authorized domains</Label>
          <Input
            id="domains"
            value={form.allowedDomains}
            onChange={(e) => set("allowedDomains", e.target.value)}
            placeholder={derivedHost || "example.com, app.example.com"}
          />
          <p className="text-xs text-muted-foreground">
            Navigation outside these domains (and their subdomains) is blocked. Defaults to the URL host.
          </p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Test account notes</Label>
        <Textarea
          id="notes"
          rows={2}
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="e.g. Sign-up is open on staging; use generated example.test emails. Never enter real customer credentials."
        />
      </div>
      <div className="rounded-lg border border-primary/20 bg-accent/50 p-4">
        <div className="flex items-start gap-3">
          <Checkbox
            id="authorized"
            checked={form.authorized}
            onCheckedChange={(v) => set("authorized", Boolean(v))}
            className="mt-0.5"
          />
          <div className="space-y-2">
            <Label htmlFor="authorized" className="flex items-center gap-1.5 leading-snug">
              <ShieldCheck className="size-4 text-primary" /> I own this website or have written authorization to run automated tests against it.
            </Label>
            <Input
              value={form.authorizedBy}
              onChange={(e) => set("authorizedBy", e.target.value)}
              placeholder="Authorized by (name / team)"
              className="max-w-sm bg-background"
            />
          </div>
        </div>
      </div>
    </>
  );

  return (
    <form onSubmit={submit} className="space-y-6">
      {editing ? (
        <div className="space-y-4">{fields}</div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Project & website</CardTitle>
            <CardDescription>Synthetic users will start every task from the website URL.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">{fields}</CardContent>
        </Card>
      )}
      <div className="flex justify-end gap-2">
        {!editing && (
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {editing ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
