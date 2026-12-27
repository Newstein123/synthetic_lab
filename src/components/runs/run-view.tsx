"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ban, FileText, GitCompare, Loader2, RefreshCw, Workflow } from "lucide-react";
import { toast } from "sonner";
import { RunStatusBadge } from "@/components/badges";
import { DecisionDialog, type DecisionDraft } from "@/components/decision-dialog";
import { DemoBanner, ProviderBadge, SyntheticNotice } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import type { ExperimentConfig, FindingRow } from "@/lib/db/types";
import { formatDate } from "@/lib/format";
import type { RunComparison } from "@/lib/research/compare";
import type { RunDetail } from "@/lib/repo/runs";
import { EvidenceDialog } from "./evidence-dialog";
import { FindingCard } from "./finding-card";
import { ResponseCard } from "./response-card";
import { AttemptCard, LivePanel } from "./usability";
import { StimulusGallery, type GalleryItem } from "@/components/stimuli/stimulus-gallery";

const ACTIVE = new Set(["waiting", "queued", "running", "analyzing"]);

export interface ComparisonData {
  previous: { id: string; run_number: number };
  comparison: RunComparison;
}

export function RunView({
  initial,
  comparison,
  stimuli,
  cost = null,
}: {
  initial: RunDetail;
  comparison: ComparisonData | null;
  stimuli: GalleryItem[];
  /** Estimated AI usage recorded for this run. */
  cost?: { calls: number; costUsd: number } | null;
}) {
  const router = useRouter();
  const t = useMessages().runs;
  const locale = useLocale();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<"cancel" | "reanalyze" | null>(null);
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ draft: DecisionDraft; title: string } | null>(null);
  // Until the user picks a tab, show findings as soon as they exist.
  const [tab, setTab] = useState<string | null>(null);
  const { run, responses, findings, report, decisions, steps, liveShots } = data;
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  const browser = run.runner === "browser";
  const unit = (position: number) => fmt(browser ? t.taskUnit : t.questionUnit, { number: position + 1 });
  const active = ACTIVE.has(run.status);
  const polling = active || run.analysis_status === "running";

  const names = useMemo(() => new Map(cfg.participants.map((p) => [p.snapshot_id, p.name])), [cfg]);
  const questionText = useMemo(() => new Map(cfg.questions.map((q) => [q.position, q.text])), [cfg]);
  const byId = useMemo(() => new Map(responses.map((r) => [r.id, r])), [responses]);

  const refresh = useCallback(async () => {
    try {
      const next = await api<RunDetail>(`/api/runs/${run.id}`);
      setData(next);
      if (!ACTIVE.has(next.run.status) && next.run.analysis_status !== "running") router.refresh();
    } catch {
      /* transient polling errors are ignored */
    }
  }, [run.id, router]);

  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(refresh, 1500);
    return () => clearInterval(timer);
  }, [polling, refresh]);

  // Keep local state in sync when the server component re-renders (router.refresh()).
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setData(initial);
  }

  async function cancel() {
    setBusy("cancel");
    try {
      await api(`/api/runs/${run.id}/cancel`, { method: "POST" });
      toast.success(t.cancelToast);
      await refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  async function reanalyze() {
    setBusy("reanalyze");
    try {
      await api(`/api/runs/${run.id}/reanalyze`, { method: "POST" });
      toast.success(t.reanalyzeToast);
      setData((d) => ({ ...d, run: { ...d.run, analysis_status: "running", status: "analyzing" } }));
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  const evidenceFor = (f: FindingRow) =>
    f.evidence_response_ids
      .map((id) => byId.get(id))
      .filter((r) => r !== undefined)
      .map((r) => ({ responseId: r.id, label: `${names.get(r.persona_snapshot_id) ?? t.participantFallback} · ${unit(r.question_position)}` }));

  const createDecision = (f: FindingRow) =>
    setDecision({
      title: f.title,
      draft: {
        project_id: run.project_id,
        finding_id: f.id,
        title: f.recommendation ? f.recommendation.split(/[.;]/)[0].slice(0, 200) : f.title,
        description: f.interpretation ?? f.observation,
        next_step: f.recommendation ?? "",
        priority: f.importance as DecisionDraft["priority"],
        status: "not_started",
      },
    });

  const pct = run.progress_total ? Math.round(((run.progress_done + run.progress_failed) / run.progress_total) * 100) : 0;
  const evidence = evidenceId ? byId.get(evidenceId) ?? null : null;
  const aiFindings = findings.filter((f) => f.source !== "rule");
  const ruleFindings = findings.filter((f) => f.source === "rule");

  return (
    <>
      <PageHeader
        title={fmt(t.heading, { experiment: run.research_experiments?.name ?? t.experimentFallback, number: run.run_number })}
        badge={
          <>
            <RunStatusBadge status={run.status} />
            <ProviderBadge provider={run.provider} />
          </>
        }
        description={
          <>
            {run.projects?.name} ·{" "}
            {fmt(browser ? t.headerCounts.tasks : t.headerCounts.questions, { participants: cfg.participants.length, count: cfg.questions.length })} ·{" "}
            {t.model} <span className="font-mono">{run.model}</span> · {fmt(t.started, { date: formatDate(run.started_at ?? run.created_at, locale) })}
          </>
        }
        back={{ href: `/experiments/${run.experiment_id}`, label: t.backToExperiment }}
        actions={
          <>
            {run.flow_run_id && (
              <Link href={`/flow-runs/${run.flow_run_id}`} className={buttonVariants({ variant: "outline" })}>
                <Workflow /> {fmt(t.partOfFlow, { n: (run.flow_position ?? 0) + 1 })}
              </Link>
            )}
            {report && (
              <Link href={`/reports/${report.id}`} className={buttonVariants()}>
                <FileText /> {t.viewReport}
              </Link>
            )}
            {run.status === "running" || run.status === "queued" ? (
              <Button variant="outline" onClick={cancel} disabled={busy !== null || run.cancel_requested}>
                {busy === "cancel" || run.cancel_requested ? <Loader2 className="animate-spin" /> : <Ban />}
                {run.cancel_requested ? t.cancelling : t.cancelRun}
              </Button>
            ) : null}
            {run.status === "completed" && run.provider !== "demo" && (
              <Button variant="outline" onClick={reanalyze} disabled={busy !== null || polling}>
                {busy === "reanalyze" ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t.rerunAnalysis}
              </Button>
            )}
          </>
        }
      />

      {run.provider === "demo" && (
        <DemoBanner>{cfg.recorded ? fmt(t.recordedBanner, { date: formatDate(cfg.recorded.date, locale), model: cfg.recorded.model, site: cfg.recorded.site }) : t.demoBanner}</DemoBanner>
      )}
      {run.provider === "mock" && (
        <DemoBanner>
          {t.mockBanner.before}
          <strong>{t.mockBanner.strong}</strong>
          {t.mockBanner.after}
        </DemoBanner>
      )}

      {polling && (
        <div className="mb-6 rounded-xl border bg-card p-5" aria-live="polite">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium">
              <Loader2 className="size-4 animate-spin text-primary" />
              {run.status === "analyzing"
                ? t.progress.analyzing
                : run.status === "waiting"
                  ? t.progress.waitingFlow
                  : run.status === "queued"
                  ? browser
                    ? t.progress.waitingWorker
                    : t.progress.queued
                  : browser
                    ? t.progress.usingWebsite
                    : t.progress.simulating}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {fmt(t.progress.done, { done: run.progress_done, total: run.progress_total })}
              {run.progress_failed > 0 && fmt(t.progress.failed, { count: run.progress_failed })}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {fmt(t.progress.note, { note: browser ? t.progress.browserNote : t.progress.serverNote, database: t.progress.databaseNote })}
          </p>
        </div>
      )}
      {browser && run.status === "running" && (
        <LivePanel
          runId={run.id}
          responses={responses}
          names={names}
          liveShots={liveShots}
          steps={steps}
          tasks={questionText}
          onDecided={refresh}
        />
      )}

      {run.error && (
        <p className="mb-6 flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {run.error}
        </p>
      )}
      {run.analysis_error && (
        <p className="mb-6 flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {run.analysis_error}
        </p>
      )}

      <SyntheticNotice className="mb-6" />

      <Tabs value={tab ?? (findings.length ? "findings" : "responses")} onValueChange={(v) => setTab(String(v))}>
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="findings">{fmt(t.tabs.findings, { count: findings.length })}</TabsTrigger>
            <TabsTrigger value="responses">
              {fmt(browser ? t.tabs.taskAttempts : t.tabs.responses, { done: run.progress_done, total: run.progress_total })}
            </TabsTrigger>
            {comparison && <TabsTrigger value="compare">{fmt(t.tabs.compare, { number: comparison.previous.run_number })}</TabsTrigger>}
            <TabsTrigger value="config">{t.tabs.config}</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="findings" className="mt-4 space-y-4">
          {findings.length === 0 ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {polling ? t.findingsPending : t.noFindings}
            </p>
          ) : (
            <>
              {aiFindings.map((f) => (
                <FindingCard
                  key={f.id}
                  finding={f}
                  index={findings.indexOf(f)}
                  evidence={evidenceFor(f)}
                  onEvidence={setEvidenceId}
                  onDecision={() => createDecision(f)}
                  decisionCount={decisions.filter((d) => d.finding_id === f.id).length}
                />
              ))}
              {ruleFindings.length > 0 && (
                <>
                  <h3 className="pt-2 text-sm font-semibold text-muted-foreground">{t.automatedChecks}</h3>
                  {ruleFindings.map((f) => (
                    <FindingCard
                      key={f.id}
                      finding={f}
                      index={findings.indexOf(f)}
                      evidence={evidenceFor(f)}
                      onEvidence={setEvidenceId}
                      onDecision={() => createDecision(f)}
                      decisionCount={decisions.filter((d) => d.finding_id === f.id).length}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="responses" className="mt-4 space-y-8">
          {cfg.questions.map((q) => (
            <section key={q.position} className="space-y-3">
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-sm text-muted-foreground">
                  {unit(q.position)}
                </span>
                {q.text}
              </h3>
              {q.success_criteria && <p className="text-xs text-muted-foreground">{fmt(t.completedWhen, { criteria: q.success_criteria })}</p>}
              <div className="grid gap-3 lg:grid-cols-2">
                {responses
                  .filter((r) => r.question_position === q.position)
                  .map((r) =>
                    browser ? (
                      <AttemptCard
                        key={r.id}
                        response={r}
                        personaName={names.get(r.persona_snapshot_id) ?? t.participantFallback}
                        steps={steps.filter((st) => st.response_id === r.id)}
                      />
                    ) : (
                      <ResponseCard key={r.id} response={r} personaName={names.get(r.persona_snapshot_id) ?? t.participantFallback} />
                    ),
                  )}
              </div>
            </section>
          ))}
        </TabsContent>

        {comparison && (
          <TabsContent value="compare" className="mt-4">
            <ComparisonPanel data={comparison} />
          </TabsContent>
        )}

        <TabsContent value="config" className="mt-4 space-y-4">
          {stimuli.length > 0 && (
            <div className="rounded-xl border bg-card p-5">
              <h3 className="mb-3 text-sm font-semibold">{t.config.screens}</h3>
              <StimulusGallery items={stimuli} />
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-5 text-sm">
              <h3 className="mb-3 font-semibold">{t.config.frozen}</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-xs text-muted-foreground">{t.config.objective}</dt>
                  <dd>{cfg.experiment.objective || t.config.notProvided}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t.config.hypothesis}</dt>
                  <dd>{cfg.experiment.hypothesis || t.config.notProvided}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t.config.additionalContext}</dt>
                  <dd className="whitespace-pre-wrap">{cfg.experiment.additional_context || t.config.none}</dd>
                </div>
                {cfg.target && (
                  <div>
                    <dt className="text-xs text-muted-foreground">{t.config.website}</dt>
                    <dd className="break-all">
                      {fmt(t.config.websiteDetail, {
                        url: cfg.target.url,
                        domains: cfg.target.allowed_domains.join(", "),
                        max: cfg.target.max_steps_per_task,
                      })}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">{t.config.participants}</dt>
                  <dd>{cfg.participants.map((p) => `${p.name} v${p.version}`).join(", ")}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-xl border bg-card p-5 text-sm">
              <h3 className="mb-3 font-semibold">{t.config.modelAndPrompts}</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-xs text-muted-foreground">{t.config.providerModel}</dt>
                  <dd className="font-mono">
                    {run.provider} / {run.model}
                  </dd>
                </div>
                {cost && cost.calls > 0 && (
                  <div>
                    <dt className="text-xs text-muted-foreground">{t.config.cost}</dt>
                    <dd className="tabular-nums">
                      {fmt(t.config.costValue, {
                        cost: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 3 }).format(cost.costUsd),
                        calls: new Intl.NumberFormat(locale).format(cost.calls),
                      })}
                    </dd>
                  </div>
                )}
                {Object.entries((run.prompt_versions as Record<string, string>) ?? {}).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground capitalize">{fmt(t.config.prompt, { name: k })}</dt>
                    <dd className="font-mono">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <EvidenceDialog
        steps={evidence && browser ? steps.filter((st) => st.response_id === evidence.id) : null}
        response={evidence}
        personaName={evidence ? names.get(evidence.persona_snapshot_id) ?? t.participantFallback : ""}
        question={evidence ? questionText.get(evidence.question_position) ?? "" : ""}
        onClose={() => setEvidenceId(null)}
      />
      <DecisionDialog open={Boolean(decision)} onOpenChange={(o) => !o && setDecision(null)} draft={decision?.draft ?? null} findingTitle={decision?.title} />
    </>
  );
}

function ComparisonPanel({ data }: { data: ComparisonData }) {
  const t = useMessages().runs.compare;
  const runNumber = useMessages().runs.runNumber;
  const { comparison: c, previous } = data;
  const headline = c.substantialDifference ? t.substantial : t.consistent;
  return (
    <div className="space-y-4">
      <div
        className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${c.substantialDifference ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
      >
        <GitCompare className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">
            {headline.before && `${headline.before} `}
            <Link href={`/runs/${previous.id}`} className="underline">
              {fmt(runNumber, { number: previous.run_number })}
            </Link>
            {headline.after}
            {!c.substantialDifference && fmt(t.reappeared, { percent: Math.round(c.stability * 100) })}
          </p>
          {c.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <p className="mt-1 text-xs opacity-80">
            {t.variance}
          </p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ComparisonList title={t.inBoth} items={c.matched.map((m) => m.b.title)} />
        <ComparisonList title={fmt(t.onlyPrevious, { number: previous.run_number })} items={c.onlyA.map((f) => f.title)} />
        <ComparisonList title={t.onlyThis} items={c.onlyB.map((f) => f.title)} />
      </div>
      {c.sentimentShifts.length > 0 && (
        <div className="rounded-xl border bg-card p-5 text-sm">
          <h3 className="mb-2 font-semibold">{t.sentimentShift}</h3>
          <ul className="space-y-1">
            {c.sentimentShifts.map((s) => (
              <li key={s.question_position} className="flex justify-between gap-2">
                <span>Q{s.question_position + 1}</span>
                <span className={s.shift >= 0.5 ? "font-medium text-amber-700" : "text-muted-foreground"}>
                  {fmt(t.sentimentChanged, { percent: Math.round(s.shift * 100) })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ComparisonList({ title, items }: { title: string; items: string[] }) {
  const t = useMessages().runs.compare;
  return (
    <div className="rounded-xl border bg-card p-5 text-sm">
      <h3 className="mb-2 font-semibold">
        {title} ({items.length})
      </h3>
      {items.length ? (
        <ul className="list-disc space-y-1 pl-4">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t.none}</p>
      )}
    </div>
  );
}
