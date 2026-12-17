import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { RunStatusBadge } from "@/components/badges";
import { DeleteButton } from "@/components/delete-button";
import { DemoBadge } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { StartRunCard } from "@/components/runs/start-run-card";
import { ScenarioBuilder } from "@/components/scenarios/scenario-builder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelative, pct } from "@/lib/format";
import { listProjects } from "@/lib/repo/projects";
import { listRuns } from "@/lib/repo/runs";
import { getScenarioDetail } from "@/lib/repo/scenarios";
import { listSyntheticUsers } from "@/lib/repo/synthetic-users";
import { getIntegrationStatus } from "@/lib/status";

export default async function ScenarioPage(props: PageProps<"/scenarios/[id]">) {
  await connection();
  const { id } = await props.params;
  const detail = await getScenarioDetail(id);
  if (!detail) notFound();
  const [projects, users, status, runs] = await Promise.all([
    listProjects(),
    listSyntheticUsers(),
    getIntegrationStatus(),
    listRuns({ scenarioId: id }),
  ]);
  const { scenario, tasks, syntheticUsers, project, application } = detail;

  return (
    <>
      <PageHeader
        back={{ href: "/scenarios", label: "Test Scenarios" }}
        title={scenario.name}
        badge={scenario.is_demo && <DemoBadge label="Demo scenario" />}
        description={project ? `Project: ${project.name}` : undefined}
        actions={
          <DeleteButton
            url={`/api/scenarios/${scenario.id}`}
            redirectTo="/scenarios"
            title="Delete scenario?"
            description="Deletes its tasks and all runs, screenshots and findings."
          />
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="order-2 xl:order-1">
          <ScenarioBuilder
            projects={projects}
            syntheticUsers={users}
            scenario={scenario}
            tasks={tasks}
            assignedIds={syntheticUsers.map((u) => u.id)}
            geminiConfigured={status.gemini.configured}
          />
        </div>
        <div className="order-1 space-y-6 xl:order-2">
          <StartRunCard
            scenarioId={scenario.id}
            taskCount={tasks.length}
            userCount={syntheticUsers.length}
            targetUrl={application?.base_url ?? null}
            status={status}
          />
          <Card>
            <CardHeader>
              <CardTitle>Previous runs</CardTitle>
            </CardHeader>
            <CardContent>
              {runs.length === 0 ? (
                <p className="text-sm text-muted-foreground">This scenario hasn&apos;t been run yet.</p>
              ) : (
                <ul className="divide-y">
                  {runs.map((r) => (
                    <li key={r.id}>
                      <Link href={`/runs/${r.id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-primary">
                        <span className="flex items-center gap-2">
                          {formatRelative(r.created_at)} {r.is_demo && <DemoBadge />}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums">{pct(r.metrics?.success_rate)}</span>
                          <RunStatusBadge status={r.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
