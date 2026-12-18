import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronDown, FlaskConical } from "lucide-react";
import { FindingTypeBadge, ImportanceBadge, LayerTag, SyntheticBadge } from "@/components/badges";
import { DemoBanner, ProviderBadge } from "@/components/demo";
import { PrintButton } from "@/components/print-button";
import { AddDecisionButton } from "@/components/reports/add-decision-button";
import { SENTIMENT_COLORS } from "@/components/reports/chart-colors";
import { SentimentChart, SingleBarChart, type SentimentRow } from "@/components/reports/report-charts";
import { ReportTabs, type ReportTab } from "@/components/reports/report-tabs";
import { TaskResults } from "@/components/reports/task-results";
import { StimulusGallery } from "@/components/stimuli/stimulus-gallery";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import type { ExperimentConfig } from "@/lib/db/types";
import { orNotFound } from "@/lib/db/util";
import { DECISION_STATUSES, EXPERIMENT_TYPE_INFO, FINDING_TYPE_LABELS, PRODUCT_STAGE_LABELS, type ExperimentType, type FindingType } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { ReportPoint } from "@/lib/research/report-types";
import { getReport } from "@/lib/repo/reports";
import { signedUrls } from "@/lib/repo/stimuli";

export const metadata: Metadata = { title: "Research report" };

const ASSESSMENT: Record<string, { label: string; cls: string }> = {
  some_support: { label: "Some support", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  mixed: { label: "Mixed signals", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  contradicted: { label: "Contradicted", cls: "bg-rose-50 text-rose-800 ring-rose-200" },
  insufficient_evidence: { label: "Insufficient evidence", cls: "bg-slate-100 text-slate-700 ring-slate-200" },
};

function Refs({ ids, index }: { ids: string[]; index: Map<string, number> }) {
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {ids
        .filter((fid) => index.has(fid))
        .map((fid) => (
          <a key={fid} href={`#finding-${fid}`} className="rounded bg-muted px-1 font-mono text-[11px] text-muted-foreground hover:text-primary">
            F{index.get(fid)! + 1}
          </a>
        ))}
    </span>
  );
}

function Points({ items, index, limit }: { items: ReportPoint[]; index: Map<string, number>; limit?: number }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.slice(0, limit).map((p, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" />
          <span>
            {p.text}
            <Refs ids={p.finding_ids} index={index} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border bg-card p-5 print:break-inside-avoid ${className ?? ""}`}>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
  const { report, run, findings, responses, steps, decisions } = await orNotFound(getReport(db, id));
  const s = report.sections;
  const lim = report.limitations;
  const cfg = run.experiment_config as unknown as ExperimentConfig;
  const usability = Boolean(cfg.target);
  const names = new Map(cfg.participants.map((p) => [p.snapshot_id, p.name]));
  const fIndex = new Map(findings.map((f, i) => [f.id, i]));
  const responseById = new Map(responses.map((r) => [r.id, r]));
  const frozenStimuli = cfg.stimuli ?? [];
  const stimulusUrls = await signedUrls(db, frozenStimuli.map((st) => st.storage_path));
  const assessment = ASSESSMENT[s.research_objectives.hypothesis_assessment.status] ?? ASSESSMENT.insufficient_evidence;
  const highFindings = findings.filter((f) => f.importance === "high").length;
  // Report items already turned into decisions are matched by title (case-insensitive).
  const trackedByTitle = new Map(decisions.map((d) => [d.title.trim().toLowerCase(), d.status as (typeof DECISION_STATUSES)[number]]));
  const findingById = new Map(findings.map((f) => [f.id, f]));
  const decisionFor = (title: string, description: string, nextStep: string, priority: "high" | "medium" | "low", findingIds: string[]) => {
    const t = title.trim().slice(0, 200);
    const finding = findingIds.map((fid) => findingById.get(fid)).find(Boolean);
    return (
      <AddDecisionButton
        tracked={trackedByTitle.get(t.toLowerCase())}
        findingTitle={finding?.title}
        draft={{ project_id: report.project_id, finding_id: finding?.id ?? null, title: t, description, next_step: nextStep, priority, status: "not_started" }}
      />
    );
  };
  const actions = [...s.recommended_actions].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const attempts = responses.filter((r) => r.task_outcome && r.task_outcome !== "cancelled");
  const completedAttempts = attempts.filter((r) => r.task_outcome === "completed").length;

  // Chart data from the stored findings and responses.
  const byType = new Map<string, number>();
  for (const f of findings) byType.set(f.type, (byType.get(f.type) ?? 0) + 1);
  const typeData = [...byType].map(([t, v]) => ({ label: FINDING_TYPE_LABELS[t as FindingType] ?? t, value: v })).sort((a, b) => b.value - a.value);
  const sentimentData: SentimentRow[] = cfg.questions.map((q) => {
    const row: SentimentRow = { question: `Q${q.position + 1}`, text: q.text, negative: 0, mixed: 0, neutral: 0, positive: 0 };
    for (const r of responses) {
      if (r.question_position === q.position && r.status === "completed" && r.sentiment && r.sentiment in SENTIMENT_COLORS) {
        row[r.sentiment as keyof typeof SENTIMENT_COLORS]++;
      }
    }
    return row;
  });
  const concernData = cfg.participants.map((p) => ({
    label: p.name,
    value: responses.filter((r) => r.persona_snapshot_id === p.snapshot_id).reduce((n, r) => n + r.concerns.length, 0),
  }));

  const groups: { title: string; items: ReportPoint[] }[] = [
    { title: "Customer needs and pain points", items: s.needs_and_pain_points },
    { title: usability ? "Interface evaluation" : "Feature and concept evaluation", items: s.concept_evaluation },
    { title: "Pricing and positioning", items: s.pricing_positioning },
    { title: "Contradictions and risks", items: s.contradictions_and_risks },
    { title: "Product opportunities", items: s.opportunities },
  ].filter((g) => g.items.length);

  const tabs: ReportTab[] = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Synthetic participants" value={lim.participants} />
            {usability ? (
              <Stat label="Tasks completed" value={`${completedAttempts}/${attempts.length}`} hint="by AI agents in a real browser" />
            ) : (
              <Stat label="Responses analysed" value={lim.responses_completed} hint={lim.responses_failed ? `${lim.responses_failed} failed` : undefined} />
            )}
            <Stat label="Findings" value={findings.length} hint={`${highFindings} high importance`} />
            <Stat label="Recommended actions" value={s.recommended_actions.length} />
          </div>

          <div className={`rounded-xl p-5 ring-1 ${assessment.cls}`}>
            <p className="text-xs font-medium tracking-wide uppercase opacity-80">Hypothesis</p>
            <p className="mt-1 font-medium">{s.research_objectives.hypothesis || "No hypothesis was stated."}</p>
            <p className="mt-3 text-sm">
              <span className="font-semibold">{assessment.label}:</span> {s.research_objectives.hypothesis_assessment.explanation}
            </p>
          </div>

          <Panel title="Summary">
            <p className="leading-relaxed">{s.executive_summary}</p>
          </Panel>

          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="Top findings">
              <Points items={s.key_findings} index={fIndex} limit={4} />
              <a href="#tab-findings" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                All findings <ArrowRight className="size-3" />
              </a>
            </Panel>
            <Panel title="What to do next">
              <ul className="space-y-2.5 text-sm">
                {actions.slice(0, 3).map((a, i) => (
                  <li key={i}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{a.title}</span>
                      <ImportanceBadge level={a.priority} label={a.priority} />
                    </div>
                    <p className="text-xs text-muted-foreground">{a.description}</p>
                  </li>
                ))}
              </ul>
              <a href="#tab-actions" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                All actions and validation plan <ArrowRight className="size-3" />
              </a>
            </Panel>
          </div>

          {lim.warnings.length > 0 && (
            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {lim.warnings[0]}
                {lim.warnings.length > 1 && (
                  <>
                    {" "}
                    <a href="#tab-evidence" className="font-medium underline print:hidden">
                      +{lim.warnings.length - 1} more limitations
                    </a>
                  </>
                )}
              </span>
            </p>
          )}
        </>
      ),
    },
    {
      id: "findings",
      label: "Findings",
      count: findings.length,
      content: (
        <>
          <Panel title="Key findings">
            <Points items={s.key_findings} index={fIndex} />
          </Panel>
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((g) => (
              <Panel key={g.title} title={g.title}>
                <Points items={g.items} index={fIndex} />
              </Panel>
            ))}
          </div>
          {s.pricing_positioning.length > 0 && (
            <p className="text-xs text-muted-foreground">Simulated price reactions are perceptions, not willingness to pay.</p>
          )}
          <details className="group rounded-xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between p-5 text-sm font-semibold">
              Charts
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-6 px-5 pb-5 md:grid-cols-2">
              <div>
                <h4 className="text-sm font-medium">Findings by type</h4>
                <SingleBarChart data={typeData} valueLabel="Findings" />
              </div>
              <div>
                <h4 className="text-sm font-medium">Concerns raised per participant</h4>
                <SingleBarChart data={concernData} valueLabel="Concerns" />
              </div>
              {!usability && (
                <div className="md:col-span-2">
                  <h4 className="text-sm font-medium">Sentiment by question</h4>
                  <p className="mb-2 text-xs text-muted-foreground">As labelled by the model; not a measure of real customer sentiment.</p>
                  <SentimentChart data={sentimentData} />
                </div>
              )}
            </div>
          </details>
        </>
      ),
    },
    ...(usability
      ? [
          {
            id: "tasks",
            label: "Task results",
            count: attempts.length,
            content: <TaskResults cfg={cfg} responses={responses} steps={steps} />,
          },
        ]
      : []),
    {
      id: "customers",
      label: "Customers",
      count: s.segments.length,
      content: (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {s.segments.map((seg) => (
              <div key={seg.snapshot_id} className="rounded-xl border bg-card p-4 text-sm print:break-inside-avoid">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{seg.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {seg.occupation} · v{seg.version}
                    </p>
                  </div>
                  <SyntheticBadge />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  {[
                    ["Experience", seg.experience_level],
                    ["Tech", seg.technical_knowledge],
                    ["Budget sens.", seg.budget_sensitivity],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md bg-muted px-2 py-1">
                      <div className="text-[10px] text-muted-foreground uppercase">{k}</div>
                      <div className="font-medium capitalize">{v}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs">
                  <span className="text-muted-foreground">Motivated by:</span> {seg.key_motivation}
                </p>
                <p className="text-xs">
                  <span className="text-muted-foreground">Main pain point:</span> {seg.key_pain_point}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            AI-generated profiles. They do not represent the size or distribution of real market segments.
          </p>
        </>
      ),
    },
    {
      id: "actions",
      label: "Actions & validation",
      count: s.recommended_actions.length,
      content: (
        <>
          <Panel title="Recommended actions">
            <div className="divide-y">
              {actions.map((a, i) => (
                <div key={i} className="py-3 text-sm first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <ImportanceBadge level={a.priority} label={`${a.priority} priority`} />
                    <Refs ids={a.finding_ids} index={fIndex} />
                  </div>
                  <p className="mt-1 text-muted-foreground">{a.description}</p>
                  <div className="mt-2">{decisionFor(a.title, a.description, "", a.priority, a.finding_ids)}</div>
                </div>
              ))}
            </div>
            <Link href={`/decisions?project=${report.project_id}`} className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-4 print:hidden`}>
              Open the Decision Center
            </Link>
          </Panel>
          <Panel title="Real-world validation plan">
            <p className="mb-3 text-xs text-muted-foreground">Test these assumptions with real customers before making product or investment decisions.</p>
            <div className="space-y-3">
              {s.validation_plan.map((v, i) => (
                <div key={i} className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">
                    {v.assumption}
                    <Refs ids={v.finding_ids} index={fIndex} />
                  </p>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Method</dt>
                      <dd>{v.method}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Who</dt>
                      <dd>{v.participants}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Success signal</dt>
                      <dd>{v.success_signal}</dd>
                    </div>
                  </dl>
                  <div className="mt-3">
                    {decisionFor(
                      `Validate: ${v.assumption}`,
                      `Who: ${v.participants}\nSuccess signal: ${v.success_signal}`,
                      v.method,
                      "medium",
                      v.finding_ids,
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </>
      ),
    },
    {
      id: "evidence",
      label: "Evidence & limitations",
      content: (
        <>
          <Panel title="Limitations">
            <ul className="space-y-1.5">
              {[
                ...lim.warnings,
                "No statistical significance can be claimed from synthetic responses.",
                "Observations are what synthetic participants said or did; interpretations are AI hypotheses about what that may mean.",
              ].map((w) => (
                <li key={w} className="flex gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" /> {w}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              {lim.participants} participants · {lim.questions} {usability ? "tasks" : "questions"} · {lim.responses_completed} responses analysed
              {lim.responses_failed ? ` · ${lim.responses_failed} failed` : ""} · run {lim.runs_of_experiment} of this experiment
            </p>
          </Panel>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Findings and their sources</h3>
            <p className="text-xs text-muted-foreground">Open a finding to see what it is based on.</p>
            {findings.map((f, i) => (
              <details key={f.id} id={`finding-${f.id}`} className="group scroll-mt-20 rounded-xl border bg-card">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-4 text-sm">
                  <span className="font-mono text-xs text-muted-foreground">F{i + 1}</span>
                  <FindingTypeBadge type={f.type} />
                  <ImportanceBadge level={f.importance} />
                  <span className="min-w-0 flex-1 font-medium">{f.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {f.evidence_response_ids.length} source{f.evidence_response_ids.length === 1 ? "" : "s"}
                  </span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-2 border-t px-4 py-3 text-sm">
                  <p>
                    <LayerTag kind={f.source === "rule" ? "rule" : "observation"} /> {f.observation}
                  </p>
                  {f.interpretation && (
                    <p className="text-muted-foreground">
                      <LayerTag kind="interpretation" /> {f.interpretation}
                    </p>
                  )}
                  {f.recommendation && (
                    <p>
                      <LayerTag kind="recommendation" /> {f.recommendation}
                    </p>
                  )}
                  <ul className="space-y-1.5 border-l-2 pl-3">
                    {f.evidence_response_ids.map((rid) => {
                      const r = responseById.get(rid);
                      if (!r) return null;
                      return (
                        <li key={rid} className="text-xs">
                          <span className="font-medium">
                            {names.get(r.persona_snapshot_id) ?? "Participant"}, {usability ? "Task " : "Q"}
                            {r.question_position + 1}:
                          </span>{" "}
                          {r.status === "completed" ? (
                            <q className="whitespace-pre-line text-muted-foreground">{r.response}</q>
                          ) : (
                            <span className="text-destructive">{r.error ?? r.status}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {usability && (
                    <Link href={`/runs/${run.id}`} className="inline-block text-xs font-medium text-primary print:hidden">
                      Open the recorded steps and screenshots →
                    </Link>
                  )}
                </div>
              </details>
            ))}
          </div>
        </>
      ),
    },
    {
      id: "setup",
      label: "Study setup",
      content: (
        <>
          <Panel title="Product">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ["Product", s.project_overview.description],
                ["Problem statement", s.project_overview.problem_statement],
                ["Target audience", s.project_overview.target_audience],
                ["Market", s.project_overview.target_market],
                ["Industry", s.project_overview.industry],
                ["Stage", PRODUCT_STAGE_LABELS[s.project_overview.product_stage as keyof typeof PRODUCT_STAGE_LABELS] ?? s.project_overview.product_stage],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                  <dd>{v || "Not provided"}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Research design">
            <div className="space-y-3 text-sm">
              <p>
                <span className="font-medium">Objective: </span>
                {s.research_objectives.objective || "Not provided"}
              </p>
              {cfg.target && (
                <p>
                  <span className="font-medium">Website tested: </span>
                  <span className="break-all">{cfg.target.url}</span>
                </p>
              )}
              <div>
                <p className="font-medium">{usability ? "Tasks" : "Questions asked"}</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  {cfg.questions.map((q) => (
                    <li key={q.position}>
                      {q.text}
                      {q.success_criteria && <span className="block text-xs text-muted-foreground">Completed when: {q.success_criteria}</span>}
                    </li>
                  ))}
                </ol>
              </div>
              {s.research_objectives.evaluation_criteria.length > 0 && (
                <p>
                  <span className="font-medium">Evaluation criteria: </span>
                  {s.research_objectives.evaluation_criteria.join(" · ")}
                </p>
              )}
            </div>
          </Panel>
          {frozenStimuli.length > 0 && (
            <Panel title="Screens shown to participants">
              <StimulusGallery
                items={frozenStimuli.map((st) => ({ key: st.id, ref: st.ref, caption: st.caption, url: stimulusUrls.get(st.storage_path) ?? null }))}
              />
              <p className="mt-2 text-xs text-muted-foreground">Reactions to static screens are simulated impressions, not observed usability behaviour.</p>
            </Panel>
          )}
        </>
      ),
    },
  ];

  return (
    <article className="mx-auto max-w-5xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/runs/${run.id}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Simulation run #{run.run_number}
        </Link>
        <PrintButton />
      </div>

      <header className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-wide text-primary uppercase">Synthetic research report</span>
          <ProviderBadge provider={report.generated_by === "ai" ? null : report.generated_by} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{report.title}</h1>
        <p className="text-sm text-muted-foreground">
          {s.project_overview.name} · {EXPERIMENT_TYPE_INFO[s.research_objectives.experiment_type as ExperimentType]?.label} · Generated{" "}
          {formatDate(report.updated_at)} by <span className="font-mono">{report.model}</span>
        </p>
        <p className="flex items-start gap-1.5 text-xs text-indigo-900">
          <SyntheticBadge className="shrink-0" />
          <span>{lim.disclaimer}</span>
        </p>
        {report.generated_by === "demo" && <DemoBanner>This report is pre-written demo content. It was not generated by Gemini.</DemoBanner>}
        {report.generated_by === "mock" && (
          <DemoBanner>This report was produced by the deterministic mock AI provider (testing mode), not by Gemini.</DemoBanner>
        )}
      </header>

      <ReportTabs tabs={tabs} />

      <footer className="mt-10 flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
        <FlaskConical className="size-3.5" /> Generated by SyntheticLab from stored simulation responses. Run #{run.run_number} · provider{" "}
        {run.provider} · model {run.model}
        {report.prompt_version && ` · ${report.prompt_version}`}.
      </footer>
    </article>
  );
}
