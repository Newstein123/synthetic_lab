import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SeverityBadge, SourceTag } from "@/components/badges";
import { DemoBanner } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { TaskMatrix } from "@/components/runs/run-summary";
import { screenshotUrl } from "@/components/runs/run-utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeRunMetrics } from "@/lib/analysis/run-metrics";
import { formatDate, formatDuration, pct } from "@/lib/format";
import { getRunDetail } from "@/lib/repo/runs";

export default async function ReportPage(props: PageProps<"/reports/[id]">) {
  await connection();
  const { id } = await props.params;
  const data = await getRunDetail(id);
  if (!data) notFound();
  const { run } = data;
  const m = run.metrics ?? computeRunMetrics(run, data.sessions, data.actions, data.tasks.length);
  const report = run.report;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ href: `/runs/${run.id}`, label: "Back to run" }}
        title={`Usability report — ${data.project?.name ?? ""}`}
        description={`${data.scenario?.name} · ${formatDate(run.finished_at ?? run.created_at)} · ${data.application?.base_url ?? ""}`}
        actions={<PrintButton />}
      />
      {run.is_demo && (
        <DemoBanner>
          <strong>Demo data — illustrative report.</strong> Generated from seeded data, not from a real browser execution.
        </DemoBanner>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Users tested", m.personas],
          ["Completed", m.tasks_completed],
          ["Failed", m.tasks_failed],
          ["Success rate", pct(m.success_rate)],
          ["Duration", formatDuration(m.duration_ms)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-xl font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Executive summary</CardTitle>
          {report && report.generated_by !== "demo" && <SourceTag kind={report.generated_by === "ai" ? "ai" : "rule"} />}
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed">
          <p>{report?.executive_summary ?? "Analysis has not completed for this run."}</p>
          {report?.strengths.length ? (
            <ul className="list-disc pl-5">
              {report.strengths.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Task outcomes</CardTitle>
        </CardHeader>
        <CardContent>
          <TaskMatrix data={data} />
        </CardContent>
      </Card>

      <h2 className="mb-3 text-lg font-semibold">Findings ({data.findings.length})</h2>
      <div className="space-y-4">
        {data.findings.map((f, i) => {
          const recs = data.recommendations.filter((r) => r.finding_id === f.id);
          const shot = f.evidence.screenshot_ids[0];
          return (
            <Card key={f.id} className="break-inside-avoid">
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">#{i + 1}</span>
                  <SeverityBadge severity={f.severity} />
                  {f.source !== "demo" && <SourceTag kind={f.source === "ai" ? "ai" : "rule"} />}
                </div>
                <h3 className="text-base font-semibold">{f.title}</h3>
                <p className="text-muted-foreground">{f.description}</p>
                <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-semibold uppercase">Evidence observed</div>
                      <p>{f.evidence.observed}</p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-violet-700 uppercase">AI interpretation</div>
                      <p>{f.ai_interpretation ?? "— (rule-based finding)"}</p>
                    </div>
                    {recs.map((r) => (
                      <div key={r.id}>
                        <div className="text-xs font-semibold text-amber-700 uppercase">Recommendation</div>
                        <p>
                          <strong>{r.title}.</strong> {r.description}
                        </p>
                      </div>
                    ))}
                  </div>
                  {shot && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={screenshotUrl(shot)} alt="Evidence screenshot" className="w-full rounded-md border" />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
