import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { DemoDataControls } from "@/components/demo-data-controls";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { hasDemoProject } from "@/lib/demo/seed";

export const metadata: Metadata = { title: "Settings" };

function Row({ label, ok, value }: { label: string; ok: boolean; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5 font-medium">
        {ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-amber-600" />}
        {value}
      </span>
    </div>
  );
}

export default async function SettingsPage() {
  const session = await requireSession();
  const ai = aiStatus();
  const demoLoaded = await hasDemoProject(session);
  const limits = config.limits;
  return (
    <>
      <PageHeader title="Settings" description="Account, integrations, limits and demo data." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
            <CardDescription>Credentials live in server environment variables and are never sent to the browser.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row label="Signed in as" ok value={session.email} />
            <Row label="Database" ok value="Supabase (Postgres, row-level security)" />
            <Row
              label="AI provider"
              ok={ai.provider === "gemini"}
              value={ai.provider === "gemini" ? `Gemini · ${ai.model}` : ai.provider === "mock" ? "Mock provider (testing only)" : "Not configured"}
            />
            {!ai.configured && (
              <p className="pt-3 text-xs text-muted-foreground">
                Add <code className="font-mono">GEMINI_API_KEY</code> to the server environment and restart to enable
                persona generation, simulations, analysis and reports.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Limits</CardTitle>
            <CardDescription>Applied to every experiment to keep costs and run times predictable.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y text-sm">
            {[
              ["Participants per experiment", limits.maxParticipants],
              ["Questions per experiment", limits.maxQuestions],
              ["Concurrent runs per user", limits.maxConcurrentRuns],
              ["Personas per generation", limits.maxPersonasPerGeneration],
              ["Attempts per simulated response", limits.maxAttempts],
              ["Model call timeout", `${Math.round(limits.aiCallTimeoutMs / 1000)}s`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium tabular-nums">{v}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Demo data</CardTitle>
            <CardDescription>
              The InvoicePro demo is pre-written example content for presentations. It is labelled as demo data everywhere
              and never presented as Gemini output.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DemoDataControls loaded={demoLoaded} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
