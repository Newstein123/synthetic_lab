import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { DemoDataControls } from "@/components/demo-data-controls";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { hasDemoProject } from "@/lib/demo/seed";
import { formatRelative } from "@/lib/format";
import { monthStart, taskAttemptsThisMonth, usageSummary } from "@/lib/ai/usage";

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

/** True when a worker heartbeat is recent enough to count as online. */
function seenWithin(iso: string | null, ms: number) {
  return iso !== null && Date.now() - Date.parse(iso) < ms;
}

export default async function SettingsPage() {
  const t = (await getMessages()).settings;
  const session = await requireSession();
  const ai = aiStatus();
  const [demoLoaded, usage, attempts, locale, workers] = await Promise.all([
    hasDemoProject(session),
    usageSummary(session.db, { since: monthStart() }),
    taskAttemptsThisMonth(session.db),
    getLocale(),
    session.db.from("worker_heartbeats").select("last_seen_at, busy").order("last_seen_at", { ascending: false }).limit(1),
  ]);
  const lastSeen = workers.data?.[0]?.last_seen_at ?? null;
  const workerOnline = seenWithin(lastSeen, 3 * 60_000);
  const limits = config.limits;
  const nf = new Intl.NumberFormat(locale);
  const usd = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 }).format(n);
  const meters = [
    { label: t.usage.cost, used: usage.costUsd, limit: limits.monthlyAiBudgetUsd, show: usd },
    { label: t.usage.attempts, used: attempts, limit: limits.monthlyTaskAttempts, show: (n: number) => nf.format(n) },
  ];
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
              label={t.worker}
              ok={workerOnline}
              value={workerOnline ? t.workerOnline : lastSeen ? fmt(t.workerOffline, { when: formatRelative(lastSeen, locale) }) : t.workerNever}
            />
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
            <CardTitle>{t.usage.title}</CardTitle>
            <CardDescription>{t.usage.description}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 text-sm md:grid-cols-2">
            <div className="space-y-4">
              {meters.map((m) => {
                const pct = m.limit > 0 ? Math.min(100, (m.used / m.limit) * 100) : 0;
                return (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{m.label}</span>
                      <span className="font-medium tabular-nums">
                        {m.limit > 0 ? fmt(t.usage.ofLimit, { used: m.show(m.used), limit: m.show(m.limit) }) : m.show(m.used)}
                      </span>
                    </div>
                    {m.limit > 0 && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                        <div className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">{t.usage.resets}</p>
            </div>
            <div className="divide-y">
              {[
                [t.usage.calls, nf.format(usage.calls)],
                [t.usage.inputTokens, nf.format(usage.inputTokens)],
                [t.usage.outputTokens, nf.format(usage.outputTokens)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2">
                  <span className="text-muted-foreground">{k}</span>
                  <span className="font-medium tabular-nums">{v}</span>
                </div>
              ))}
              <p className="pt-2 text-xs text-muted-foreground">
                {fmt(t.usage.priceNote, { input: usd(config.pricing.inputPerMillion), output: usd(config.pricing.outputPerMillion) })}
              </p>
            </div>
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
