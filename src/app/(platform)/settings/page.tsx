import { connection } from "next/server";
import { CheckCircle2, Database, Globe, KeyRound, MonitorPlay, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ResetDemoButton } from "@/components/reset-demo-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { config } from "@/lib/config";
import { formatDuration } from "@/lib/format";
import { getIntegrationStatus } from "@/lib/status";

export const metadata = { title: "Settings" };

function Status({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${ok ? "text-emerald-700" : "text-amber-700"}`}>
      {ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {label}
    </span>
  );
}

export default async function SettingsPage() {
  await connection();
  const status = await getIntegrationStatus();
  const limits = config.limits;
  const policies = [
    "Only http(s) URLs; URLs with embedded credentials are rejected.",
    "Every request is checked: private, link-local, CGNAT and reserved IP ranges are blocked after DNS resolution.",
    "Cloud metadata endpoints (169.254.169.254, metadata.google.internal, …) are always blocked.",
    "Top-level navigations and redirects must stay within the project's authorized domains.",
    `Loopback targets (localhost sandbox) are ${status.allowLocalTargets ? "ALLOWED (SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true — disable in shared deployments)" : "blocked"}.`,
    "Each synthetic user runs in a fresh, isolated browser context (no shared cookies or storage).",
    "Downloads are disabled; file uploads, popups and new windows are blocked.",
    "The AI can only emit 8 validated action types against element handles from the current page — no scripts or arbitrary selectors.",
    "Clicks on elements that look destructive (delete, pay, cancel subscription…) pause the run for human approval.",
    "Synthetic users use generated example.test identities — never real customer credentials.",
    "API keys stay on the server; the browser under test never receives them.",
  ];
  return (
    <>
      <PageHeader title="Settings" description="Integrations, safety limits and security policy for AI browser simulations." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" /> Google Gemini
            </CardTitle>
            <CardDescription>Synthetic user generation, task suggestions, action planning, verification and reports.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Status ok={status.gemini.configured} label={status.gemini.configured ? "API key configured" : "GEMINI_API_KEY not set"} />
            <p className="text-muted-foreground">
              Model: <code className="font-mono">{status.gemini.model}</code>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MonitorPlay className="size-4 text-primary" /> Playwright
            </CardTitle>
            <CardDescription>Headless Chromium for real browser sessions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Status ok={status.playwright.available} label={status.playwright.available ? "Ready" : "Unavailable"} />
            <p className="text-muted-foreground">{status.playwright.detail}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4 text-primary" /> Database
            </CardTitle>
            <CardDescription>Projects, profiles, runs, evidence and findings.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Status ok label={status.database.kind === "supabase" ? "Supabase / PostgreSQL" : "Local JSON store (.data/)"} />
            {status.database.kind === "json" && (
              <p className="text-muted-foreground">Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to use PostgreSQL.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" /> Security policy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {policies.map((p) => (
                <li key={p} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {p}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="size-4 text-primary" /> Execution limits
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {[
                  ["Max steps per task (cap)", limits.maxStepsPerTask],
                  ["Max synthetic users per run", limits.maxSyntheticUsersPerRun],
                  ["Parallel browser sessions", limits.sessionConcurrency],
                  ["Action timeout", formatDuration(limits.actionTimeoutMs)],
                  ["Navigation timeout", formatDuration(limits.navigationTimeoutMs)],
                  ["Run timeout", formatDuration(limits.runTimeoutMs)],
                  ["Approval timeout", formatDuration(limits.approvalTimeoutMs)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Demo data</CardTitle>
              <CardDescription>Restore the InvoicePro demo project, profiles, scenario and labeled demo run.</CardDescription>
            </CardHeader>
            <CardContent>
              <ResetDemoButton />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
