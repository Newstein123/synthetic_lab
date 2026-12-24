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
import { SeverityBadge, UxIssueList } from "@/components/reports/ux-issue-list";
import { StimulusGallery } from "@/components/stimuli/stimulus-gallery";
import { buttonVariants } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import type { ExperimentConfig } from "@/lib/db/types";
import { orNotFound } from "@/lib/db/util";
import { getLocale, getMessages } from "@/i18n/server";
import { fmt, plural } from "@/i18n/format";
import type { DECISION_STATUSES, ExperimentType, FindingType } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { ReportPoint } from "@/lib/research/report-types";
import { getReport } from "@/lib/repo/reports";
import { compareIssues, severityCounts, smoothTasks, type UxSeverity } from "@/lib/research/ux-issues";
import { signedUrls } from "@/lib/repo/stimuli";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).reports.metaTitle };
}

const ASSESSMENT: Record<string, { key: "some_support" | "mixed" | "contradicted" | "insufficient_evidence"; cls: string }> = {
  some_support: { key: "some_support", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  mixed: { key: "mixed", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  contradicted: { key: "contradicted", cls: "bg-rose-50 text-rose-800 ring-rose-200" },
  insufficient_evidence: { key: "insufficient_evidence", cls: "bg-slate-100 text-slate-700 ring-slate-200" },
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
const ISSUE_PRIORITY: Record<UxSeverity, "high" | "medium" | "low"> = { blocker: "high", major: "medium", minor: "low" };

export default async function ReportPage({ params }: PageProps<"/[lang]/reports/[id]">) {
  const { id } = await params;
  const messages = await getMessages();
  const t = messages.reports;
  const dom = messages.domain;
  const locale = await getLocale();
  const { db } = await requireSession();
  const { report, run, findings, responses, steps, decisions, previous } = await orNotFound(getReport(db, id));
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
    const key = title.trim().slice(0, 200);
    const finding = findingIds.map((fid) => findingById.get(fid)).find(Boolean);
    return (
      <AddDecisionButton
        tracked={trackedByTitle.get(key.toLowerCase())}
        findingTitle={finding?.title}
        draft={{ project_id: report.project_id, finding_id: finding?.id ?? null, title: key, description, next_step: nextStep, priority, status: "not_started" }}
      />
    );
  };
  // Persona attributes are stored enum values; English shows them as-is (capitalised by CSS).
  const attr = (v: string, labels: Record<string, string>) => (locale === "en" ? v : (labels[v] ?? v));
  const actions = [...s.recommended_actions].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const attempts = responses.filter((r) => r.task_outcome && r.task_outcome !== "cancelled");
  const completedAttempts = attempts.filter((r) => r.task_outcome === "completed").length;
  // Usability reports generated since issues were added are organised around them.
  const issues = usability ? s.ux_issues : undefined;
  const issueCounts = issues ? severityCounts(issues) : null;
  const comparison = issues && previous ? compareIssues(issues, previous.issues) : null;
  const smooth = issues ? smoothTasks(cfg.questions, attempts) : [];
  const participants = cfg.participants.map((p) => ({ snapshot_id: p.snapshot_id, name: p.name }));

  // Chart data from the stored findings and responses.
  const byType = new Map<string, number>();
  for (const f of findings) byType.set(f.type, (byType.get(f.type) ?? 0) + 1);
  const typeData = [...byType].map(([type, v]) => ({ label: dom.findingType[type as FindingType] ?? type, value: v })).sort((a, b) => b.value - a.value);
  const sentimentData: SentimentRow[] = cfg.questions.map((q) => {
    const row: SentimentRow = { question: fmt(t.questionShort, { n: q.position + 1 }), text: q.text, negative: 0, mixed: 0, neutral: 0, positive: 0 };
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
    { title: t.groups.needs, items: s.needs_and_pain_points },
    { title: usability ? t.groups.interface : t.groups.concept, items: s.concept_evaluation },
    { title: t.groups.pricing, items: s.pricing_positioning },
    { title: t.groups.risks, items: s.contradictions_and_risks },
    { title: t.groups.opportunities, items: s.opportunities },
  ].filter((g) => g.items.length);

  const tabs: ReportTab[] = [
    {
      id: "overview",
      label: t.tabs.overview,
      content: (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label={t.stats.participants} value={lim.participants} />
            {issues ? (
              <Stat label={t.stats.tasksCompleted} value={fmt(t.ux.tasksCompletedValue, { done: completedAttempts, total: attempts.length })} hint={t.ux.tasksCompletedHint} />
            ) : usability ? (
              <Stat label={t.stats.tasksCompleted} value={`${completedAttempts}/${attempts.length}`} hint={t.stats.tasksCompletedHint} />
            ) : (
              <Stat
                label={t.stats.responsesAnalysed}
                value={lim.responses_completed}
                hint={lim.responses_failed ? fmt(t.stats.failed, { count: lim.responses_failed }) : undefined}
              />
            )}
            {issues && issueCounts ? (
              <Stat label={t.ux.issuesFound} value={issues.length} hint={fmt(t.ux.issuesHint, issueCounts)} />
            ) : (
              <Stat label={t.stats.findings} value={findings.length} hint={fmt(t.stats.highImportance, { count: highFindings })} />
            )}
            <Stat label={t.stats.recommendedActions} value={s.recommended_actions.length} />
          </div>

          {(!usability || s.research_objectives.hypothesis) && (
            <div className={`rounded-xl p-5 ring-1 ${assessment.cls}`}>
              <p className="text-xs font-medium tracking-wide uppercase opacity-80">{t.hypothesis}</p>
              <p className="mt-1 font-medium">{s.research_objectives.hypothesis || t.noHypothesis}</p>
              <p className="mt-3 text-sm">
                <span className="font-semibold">{t.assessment[assessment.key]}:</span> {s.research_objectives.hypothesis_assessment.explanation}
              </p>
            </div>
          )}

          <Panel title={t.summary}>
            <p className="leading-relaxed">{s.executive_summary}</p>
          </Panel>

          {issues && (
            <div className="grid gap-4 md:grid-cols-2">
              <Panel title={t.ux.topIssues}>
                {issues.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.ux.noIssues}</p>
                ) : (
                  <ol className="space-y-2.5 text-sm">
                    {issues.slice(0, 4).map((issue, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <SeverityBadge severity={issue.severity} />
                        <a href={`#issue-${i + 1}`} className="min-w-0 flex-1 hover:text-primary">
                          <span className="font-medium">{issue.title}</span>
                          <span className="block text-xs text-muted-foreground">{fmt(t.ux.testers, { count: issue.testers, total: cfg.participants.length })}</span>
                        </a>
                      </li>
                    ))}
                  </ol>
                )}
                <a href="#tab-issues" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                  {t.ux.allIssues} <ArrowRight className="size-3" />
                </a>
              </Panel>
              <Panel title={t.ux.workedWell}>
                {smooth.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.ux.nothingSmooth}</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {smooth.map((st) => (
                      <li key={st.position} className="flex gap-2">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span>
                          {plural(t.ux.workedWellItem, st.testers, { n: st.position + 1, steps: st.medianSteps })}
                          <span className="block text-xs text-muted-foreground">{cfg.questions.find((q) => q.position === st.position)?.text}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {comparison && previous && (
                  <div className="mt-4 border-t pt-3 text-sm">
                    <p className="font-medium">{fmt(t.ux.compareTitle, { n: previous.runNumber })}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmt(t.ux.compareLine, {
                        new: comparison.changes.filter((c) => c === "new").length,
                        recurring: comparison.changes.filter((c) => c === "recurring").length,
                        notSeen: comparison.notSeen.length,
                      })}
                    </p>
                  </div>
                )}
              </Panel>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {!issues && (
              <Panel title={t.topFindings}>
                <Points items={s.key_findings} index={fIndex} limit={4} />
                <a href="#tab-findings" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                  {t.allFindings} <ArrowRight className="size-3" />
                </a>
              </Panel>
            )}
            <Panel title={t.whatNext}>
              <ul className="space-y-2.5 text-sm">
                {actions.slice(0, 3).map((a, i) => (
                  <li key={i}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{a.title}</span>
                      <ImportanceBadge level={a.priority} label={t.priorityShort[a.priority]} />
                    </div>
                    <p className="text-xs text-muted-foreground">{a.description}</p>
                  </li>
                ))}
              </ul>
              <a href="#tab-actions" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary print:hidden">
                {t.allActions} <ArrowRight className="size-3" />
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
                      {plural(t.moreLimitations, lim.warnings.length - 1)}
                    </a>
                  </>
                )}
              </span>
            </p>
          )}
        </>
      ),
    },
    ...(issues
      ? [
          {
            id: "issues",
            label: t.ux.tab,
            count: issues.length,
            content: (
              <>
                {issues.length === 0 && !s.ux_unfinished?.length ? (
                  <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">{t.ux.noIssues}</p>
                ) : (
                  <UxIssueList
                    issues={issues}
                    changes={comparison?.changes}
                    previousRun={previous?.runNumber}
                    participants={participants}
                    responses={attempts}
                    steps={steps}
                    unfinished={s.ux_unfinished}
                    actions={issues.map((issue) =>
                      decisionFor(fmt(t.ux.addToDecisions, { title: issue.title }), issue.what_happened, issue.suggested_fix, ISSUE_PRIORITY[issue.severity], []),
                    )}
                  />
                )}
                {comparison && previous && comparison.notSeen.length > 0 && (
                  <Panel title={fmt(t.ux.notSeenTitle, { n: previous.runNumber })}>
                    <p className="mb-3 text-xs text-muted-foreground">{t.ux.notSeenNote}</p>
                    <ul className="space-y-2 text-sm">
                      {comparison.notSeen.map((issue, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <SeverityBadge severity={issue.severity} />
                          <span>{issue.title}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href={`/reports/${previous.reportId}`} className="mt-3 inline-block text-xs font-medium text-primary print:hidden">
                      {fmt(t.ux.openPrevious, { n: previous.runNumber })}
                    </Link>
                  </Panel>
                )}
                <p className="text-xs text-muted-foreground">{t.ux.issuesNote}</p>
              </>
            ),
          },
        ]
      : [
          {
            id: "findings",
            label: t.tabs.findings,
            count: findings.length,
            content: (
              <>
                <Panel title={t.keyFindings}>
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
                  <p className="text-xs text-muted-foreground">{t.pricingNote}</p>
                )}
                <details className="group rounded-xl border bg-card">
                  <summary className="flex cursor-pointer list-none items-center justify-between p-5 text-sm font-semibold">
                    {t.charts}
                    <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-6 px-5 pb-5 md:grid-cols-2">
                    <div>
                      <h4 className="text-sm font-medium">{t.findingsByType}</h4>
                      <SingleBarChart data={typeData} valueLabel={t.findingsValue} />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium">{t.concernsPerParticipant}</h4>
                      <SingleBarChart data={concernData} valueLabel={t.concernsValue} />
                    </div>
                    {!usability && (
                      <div className="md:col-span-2">
                        <h4 className="text-sm font-medium">{t.sentimentByQuestion}</h4>
                        <p className="mb-2 text-xs text-muted-foreground">{t.sentimentNote}</p>
                        <SentimentChart data={sentimentData} />
                      </div>
                    )}
                  </div>
                </details>
              </>
            ),
          }
        ]),
    ...(usability
      ? [
          {
            id: "tasks",
            label: issues ? t.ux.tasksTab : t.tabs.tasks,
            count: attempts.length,
            content: <TaskResults cfg={cfg} responses={responses} steps={steps} withIssues={Boolean(issues)} />,
          },
        ]
      : []),
    {
      id: "customers",
      label: issues ? t.ux.testersTab : t.tabs.customers,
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
                    [t.segment.experience, attr(seg.experience_level, dom.experienceLevel)],
                    [t.segment.tech, attr(seg.technical_knowledge, dom.level)],
                    [t.segment.budget, attr(seg.budget_sensitivity, dom.level)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md bg-muted px-2 py-1">
                      <div className="text-[10px] text-muted-foreground uppercase">{k}</div>
                      <div className="font-medium capitalize">{v}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs">
                  <span className="text-muted-foreground">{t.segment.motivatedBy}</span> {seg.key_motivation}
                </p>
                <p className="text-xs">
                  <span className="text-muted-foreground">{t.segment.mainPainPoint}</span> {seg.key_pain_point}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t.segmentsNote}
          </p>
        </>
      ),
    },
    {
      id: "actions",
      label: t.tabs.actions,
      count: s.recommended_actions.length,
      content: (
        <>
          <Panel title={t.stats.recommendedActions}>
            <div className="divide-y">
              {actions.map((a, i) => (
                <div key={i} className="py-3 text-sm first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <ImportanceBadge level={a.priority} label={fmt(t.priorityBadge, { priority: t.priorityShort[a.priority] })} />
                    <Refs ids={a.finding_ids} index={fIndex} />
                  </div>
                  <p className="mt-1 text-muted-foreground">{a.description}</p>
                  <div className="mt-2">{decisionFor(a.title, a.description, "", a.priority, a.finding_ids)}</div>
                </div>
              ))}
            </div>
            <Link href={`/decisions?project=${report.project_id}`} className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-4 print:hidden`}>
              {t.openDecisionCenter}
            </Link>
          </Panel>
          <Panel title={t.validationPlan}>
            <p className="mb-3 text-xs text-muted-foreground">{t.validationNote}</p>
            <div className="space-y-3">
              {s.validation_plan.map((v, i) => (
                <div key={i} className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">
                    {v.assumption}
                    <Refs ids={v.finding_ids} index={fIndex} />
                  </p>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">{t.method}</dt>
                      <dd>{v.method}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.who}</dt>
                      <dd>{v.participants}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.successSignal}</dt>
                      <dd>{v.success_signal}</dd>
                    </div>
                  </dl>
                  <div className="mt-3">
                    {decisionFor(
                      fmt(t.validateTitle, { assumption: v.assumption }),
                      fmt(t.validateDescription, { participants: v.participants, signal: v.success_signal }),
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
      label: t.tabs.evidence,
      content: (
        <>
          <Panel title={t.limitations}>
            <ul className="space-y-1.5">
              {[...lim.warnings, t.noSignificance, t.observationsNote].map((w) => (
                <li key={w} className="flex gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" /> {w}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              {fmt(t.limitsLine.participants, { count: lim.participants })} ·{" "}
              {fmt(usability ? t.limitsLine.tasks : t.limitsLine.questions, { count: lim.questions })} ·{" "}
              {fmt(t.limitsLine.responses, { count: lim.responses_completed })}
              {lim.responses_failed ? fmt(t.limitsLine.failed, { count: lim.responses_failed }) : ""} ·{" "}
              {fmt(t.limitsLine.run, { n: lim.runs_of_experiment })}
            </p>
          </Panel>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">{t.findingsSources}</h3>
            <p className="text-xs text-muted-foreground">{t.openFindingHint}</p>
            {findings.map((f, i) => (
              <details key={f.id} id={`finding-${f.id}`} className="group scroll-mt-20 rounded-xl border bg-card">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-4 text-sm">
                  <span className="font-mono text-xs text-muted-foreground">F{i + 1}</span>
                  <FindingTypeBadge type={f.type} />
                  <ImportanceBadge level={f.importance} />
                  <span className="min-w-0 flex-1 font-medium">{f.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {plural(t.sources, f.evidence_response_ids.length)}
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
                            {names.get(r.persona_snapshot_id) ?? t.participant}, {usability ? t.evidenceTask : t.evidenceQuestion}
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
                      {t.openSteps}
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
      label: t.tabs.setup,
      content: (
        <>
          <Panel title={t.product}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                [t.setup.product, s.project_overview.description],
                [t.setup.problem, s.project_overview.problem_statement],
                [t.setup.audience, s.project_overview.target_audience],
                [t.setup.market, s.project_overview.target_market],
                [t.setup.industry, s.project_overview.industry],
                [t.setup.stage, dom.productStage[s.project_overview.product_stage as keyof typeof dom.productStage] ?? s.project_overview.product_stage],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                  <dd>{v || t.notProvided}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title={t.researchDesign}>
            <div className="space-y-3 text-sm">
              <p>
                <span className="font-medium">{t.objective}</span>
                {s.research_objectives.objective || t.notProvided}
              </p>
              {cfg.target && (
                <p>
                  <span className="font-medium">{t.websiteTested}</span>
                  <span className="break-all">{cfg.target.url}</span>
                </p>
              )}
              {cfg.target?.auto_approve && <p className="text-xs text-muted-foreground">{t.autoApproved}</p>}
              <div>
                <p className="font-medium">{usability ? t.tasks : t.questionsAsked}</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  {cfg.questions.map((q) => (
                    <li key={q.position}>
                      {q.text}
                      {q.success_criteria && <span className="block text-xs text-muted-foreground">{fmt(t.completedWhen, { criteria: q.success_criteria })}</span>}
                    </li>
                  ))}
                </ol>
              </div>
              {s.research_objectives.evaluation_criteria.length > 0 && (
                <p>
                  <span className="font-medium">{t.evaluationCriteria}</span>
                  {s.research_objectives.evaluation_criteria.join(" · ")}
                </p>
              )}
            </div>
          </Panel>
          {frozenStimuli.length > 0 && (
            <Panel title={t.screensShown}>
              <StimulusGallery
                items={frozenStimuli.map((st) => ({ key: st.id, ref: st.ref, caption: st.caption, url: stimulusUrls.get(st.storage_path) ?? null }))}
              />
              <p className="mt-2 text-xs text-muted-foreground">{t.screensNote}</p>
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
          {fmt(t.backToRun, { n: run.run_number })}
        </Link>
        <PrintButton />
      </div>

      <header className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-wide text-primary uppercase">{t.kicker}</span>
          <ProviderBadge provider={report.generated_by === "ai" ? null : report.generated_by} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{report.title}</h1>
        <p className="text-sm text-muted-foreground">
          {s.project_overview.name} · {dom.experimentType[s.research_objectives.experiment_type as ExperimentType]?.label} · {t.generated}{" "}
          {formatDate(report.updated_at, locale)} {t.by} <span className="font-mono">{report.model}</span>
        </p>
        <p className="flex items-start gap-1.5 text-xs text-indigo-900">
          <SyntheticBadge className="shrink-0" />
          <span>{t.syntheticDisclaimer}</span>
        </p>
        {report.generated_by === "demo" && (
          <DemoBanner>
            {cfg.recorded ? fmt(t.recordedBanner, { date: formatDate(cfg.recorded.date, locale), model: cfg.recorded.model, site: cfg.recorded.site }) : t.demoBanner}
          </DemoBanner>
        )}
        {report.generated_by === "mock" && (
          <DemoBanner>{t.mockBanner}</DemoBanner>
        )}
      </header>

      <ReportTabs tabs={tabs} />

      <footer className="mt-10 flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
        <FlaskConical className="size-3.5" /> {fmt(t.footer, { n: run.run_number, provider: run.provider, model: run.model })}
        {report.prompt_version && ` · ${report.prompt_version}`}.
      </footer>
    </article>
  );
}
