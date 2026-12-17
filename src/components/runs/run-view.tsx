"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ban, FileText, GitCompare, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { RunStatusBadge } from "@/components/badges";
import { DecisionDialog, type DecisionDraft } from "@/components/decision-dialog";
import { DemoBanner, ProviderBadge, SyntheticNotice } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const ACTIVE = new Set(["queued", "running", "analyzing"]);

export interface ComparisonData {
  previous: { id: string; run_number: number };
  comparison: RunComparison;
}

export function RunView({
  initial,
  comparison,
  stimuli,
}: {
  initial: RunDetail;
  comparison: ComparisonData | null;
  stimuli: GalleryItem[];
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<"cancel" | "reanalyze" | null>(null);
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ draft: DecisionDraft; title: string } | null>(null);
  // Until the user picks a tab, show findings as soon as they exist.
  const [tab, setTab] = useState<string | null>(null);
  const { run, responses, findings, report, decisions, steps, liveShots } = data;
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  const browser = run.runner === "browser";
  const unit = browser ? "Task" : "Q";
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
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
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
      toast.success("Cancelling… the current model calls will finish first.");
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
      toast.success("Re-running analysis on the stored responses…");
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
      .map((r) => ({ responseId: r.id, label: `${names.get(r.persona_snapshot_id) ?? "Participant"} · ${unit}${browser ? " " : ""}${r.question_position + 1}` }));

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
        title={`${run.research_experiments?.name ?? "Experiment"} · run #${run.run_number}`}
        badge={
          <>
            <RunStatusBadge status={run.status} />
            <ProviderBadge provider={run.provider} />
          </>
        }
        description={
          <>
            {run.projects?.name} · {cfg.participants.length} synthetic participants × {cfg.questions.length} {browser ? "tasks" : "questions"} ·
            Model <span className="font-mono">{run.model}</span> · Started {formatDate(run.started_at ?? run.created_at)}
          </>
        }
        back={{ href: `/experiments/${run.experiment_id}`, label: "Experiment" }}
        actions={
          <>
            {report && (
              <Link href={`/reports/${report.id}`} className={buttonVariants()}>
                <FileText /> View report
              </Link>
            )}
            {run.status === "running" || run.status === "queued" ? (
              <Button variant="outline" onClick={cancel} disabled={busy !== null || run.cancel_requested}>
                {busy === "cancel" || run.cancel_requested ? <Loader2 className="animate-spin" /> : <Ban />}
                {run.cancel_requested ? "Cancelling…" : "Cancel run"}
              </Button>
            ) : null}
            {run.status === "completed" && run.provider !== "demo" && (
              <Button variant="outline" onClick={reanalyze} disabled={busy !== null || polling}>
                {busy === "reanalyze" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Re-run analysis
              </Button>
            )}
          </>
        }
      />

      {run.provider === "demo" && (
        <DemoBanner>This run contains pre-written demo content for illustration. It was not executed by Gemini.</DemoBanner>
      )}
      {run.provider === "mock" && (
        <DemoBanner>
          This run used the deterministic <strong>mock AI provider</strong> (testing mode). Responses and findings are
          template output, not Gemini simulations.
        </DemoBanner>
      )}

      {polling && (
        <div className="mb-6 rounded-xl border bg-card p-5" aria-live="polite">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium">
              <Loader2 className="size-4 animate-spin text-primary" />
              {run.status === "analyzing"
                ? "Analysing responses and writing the report…"
                : run.status === "queued"
                  ? browser
                    ? "Waiting for a browser worker…"
                    : "Queued…"
                  : browser
                    ? "Participants are using the website…"
                    : "Simulating responses…"}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {run.progress_done}/{run.progress_total} completed
              {run.progress_failed > 0 && `, ${run.progress_failed} failed`}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {browser
              ? "A separate browser worker runs this test. If it stays queued, make sure the worker is running (npm run worker)."
              : "The simulation runs on the server and continues if you close this page."}{" "}
            Progress shown here is read from the database.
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
            <TabsTrigger value="findings">Findings ({findings.length})</TabsTrigger>
            <TabsTrigger value="responses">
              {browser ? "Task attempts" : "Responses"} ({run.progress_done}/{run.progress_total})
            </TabsTrigger>
            {comparison && <TabsTrigger value="compare">Compare with run #{comparison.previous.run_number}</TabsTrigger>}
            <TabsTrigger value="config">Configuration</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="findings" className="mt-4 space-y-4">
          {findings.length === 0 ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {polling ? "Findings appear when the analysis finishes." : "No findings were produced for this run."}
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
                  <h3 className="pt-2 text-sm font-semibold text-muted-foreground">Automated checks: gaps and data quality</h3>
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
                  {unit}
                  {browser ? " " : ""}
                  {q.position + 1}
                </span>
                {q.text}
              </h3>
              {q.success_criteria && <p className="text-xs text-muted-foreground">Completed when: {q.success_criteria}</p>}
              <div className="grid gap-3 lg:grid-cols-2">
                {responses
                  .filter((r) => r.question_position === q.position)
                  .map((r) =>
                    browser ? (
                      <AttemptCard
                        key={r.id}
                        response={r}
                        personaName={names.get(r.persona_snapshot_id) ?? "Participant"}
                        steps={steps.filter((st) => st.response_id === r.id)}
                      />
                    ) : (
                      <ResponseCard key={r.id} response={r} personaName={names.get(r.persona_snapshot_id) ?? "Participant"} />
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
              <h3 className="mb-3 text-sm font-semibold">Screens shown to participants</h3>
              <StimulusGallery items={stimuli} />
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-5 text-sm">
              <h3 className="mb-3 font-semibold">Frozen experiment configuration</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Objective</dt>
                  <dd>{cfg.experiment.objective || "Not provided"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Hypothesis</dt>
                  <dd>{cfg.experiment.hypothesis || "Not provided"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Additional context</dt>
                  <dd className="whitespace-pre-wrap">{cfg.experiment.additional_context || "None"}</dd>
                </div>
                {cfg.target && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Website under test</dt>
                    <dd className="break-all">
                      {cfg.target.url} (allowed: {cfg.target.allowed_domains.join(", ")}; max {cfg.target.max_steps_per_task} steps per task)
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">Participants (snapshot versions)</dt>
                  <dd>{cfg.participants.map((p) => `${p.name} v${p.version}`).join(", ")}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-xl border bg-card p-5 text-sm">
              <h3 className="mb-3 font-semibold">Model and prompts</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Provider / model</dt>
                  <dd className="font-mono">
                    {run.provider} / {run.model}
                  </dd>
                </div>
                {Object.entries((run.prompt_versions as Record<string, string>) ?? {}).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground capitalize">{k} prompt</dt>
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
        personaName={evidence ? names.get(evidence.persona_snapshot_id) ?? "Participant" : ""}
        question={evidence ? questionText.get(evidence.question_position) ?? "" : ""}
        onClose={() => setEvidenceId(null)}
      />
      <DecisionDialog open={Boolean(decision)} onOpenChange={(o) => !o && setDecision(null)} draft={decision?.draft ?? null} findingTitle={decision?.title} />
    </>
  );
}

function ComparisonPanel({ data }: { data: ComparisonData }) {
  const { comparison: c, previous } = data;
  return (
    <div className="space-y-4">
      <div
        className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${c.substantialDifference ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
      >
        <GitCompare className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">
            {c.substantialDifference ? "Substantial differences from" : "Broadly consistent with"}{" "}
            <Link href={`/runs/${previous.id}`} className="underline">
              run #{previous.run_number}
            </Link>
            {!c.substantialDifference && <> · {Math.round(c.stability * 100)}% of findings reappeared</>}
          </p>
          {c.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <p className="mt-1 text-xs opacity-80">
            Synthetic runs vary between executions. Findings that only appear once are less reliable.
          </p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ComparisonList title="In both runs" items={c.matched.map((m) => m.b.title)} />
        <ComparisonList title={`Only in run #${previous.run_number}`} items={c.onlyA.map((f) => f.title)} />
        <ComparisonList title="Only in this run" items={c.onlyB.map((f) => f.title)} />
      </div>
      {c.sentimentShifts.length > 0 && (
        <div className="rounded-xl border bg-card p-5 text-sm">
          <h3 className="mb-2 font-semibold">Sentiment shift by question</h3>
          <ul className="space-y-1">
            {c.sentimentShifts.map((s) => (
              <li key={s.question_position} className="flex justify-between gap-2">
                <span>Q{s.question_position + 1}</span>
                <span className={s.shift >= 0.5 ? "font-medium text-amber-700" : "text-muted-foreground"}>
                  {Math.round(s.shift * 100)}% of responses changed sentiment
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
  return (
    <div className="rounded-xl border bg-card p-5 text-sm">
      <h3 className="mb-2 font-semibold">
        {title} ({items.length})
      </h3>
      {items.length ? (
        <ul className="list-disc space-y-1 pl-4">
          {items.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">None</p>
      )}
    </div>
  );
}
