import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { DemoDataControls } from "@/components/demo-data-controls";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmt } from "@/i18n/format";
import { getMessages } from "@/i18n/server";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { hasDemoProject } from "@/lib/demo/seed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).settings.title };
}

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
  const t = (await getMessages()).settings;
  const session = await requireSession();
  const ai = aiStatus();
  const demoLoaded = await hasDemoProject(session);
  const limits = config.limits;
  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.integrations}</CardTitle>
            <CardDescription>{t.integrationsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row label={t.signedInAs} ok value={session.email} />
            <Row label={t.database} ok value={t.databaseValue} />
            <Row
              label={t.aiProvider}
              ok={ai.provider === "gemini"}
              value={ai.provider === "gemini" ? `Gemini · ${ai.model}` : ai.provider === "mock" ? t.mockProvider : t.notConfigured}
            />
            {!ai.configured && (
              <p className="pt-3 text-xs text-muted-foreground">
                {t.geminiHint.before}
                <code className="font-mono">GEMINI_API_KEY</code>
                {t.geminiHint.after}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t.limits}</CardTitle>
            <CardDescription>{t.limitsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y text-sm">
            {[
              [t.limit.participants, limits.maxParticipants],
              [t.limit.questions, limits.maxQuestions],
              [t.limit.concurrentRuns, limits.maxConcurrentRuns],
              [t.limit.personasPerGeneration, limits.maxPersonasPerGeneration],
              [t.limit.attempts, limits.maxAttempts],
              [t.limit.timeout, fmt(t.seconds, { count: Math.round(limits.aiCallTimeoutMs / 1000) })],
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
            <CardTitle>{t.demoData}</CardTitle>
            <CardDescription>{t.demoDataDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <DemoDataControls loaded={demoLoaded} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
