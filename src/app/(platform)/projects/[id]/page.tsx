import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ExternalLink, Globe, ListChecks, Plus, ShieldCheck, Users } from "lucide-react";
import { RunStatusBadge } from "@/components/badges";
import { DeleteButton } from "@/components/delete-button";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PersonaAvatar } from "@/components/persona-avatar";
import { EditProjectDialog } from "@/components/projects/edit-project-dialog";
import { SiteCheckButton } from "@/components/projects/site-check-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDuration, pct } from "@/lib/format";
import { getProject } from "@/lib/repo/projects";
import { listScenarios } from "@/lib/repo/scenarios";

export default async function ProjectPage(props: PageProps<"/projects/[id]">) {
  await connection();
  const { id } = await props.params;
  const data = await getProject(id);
  if (!data) notFound();
  const { project, application, runs, syntheticUsers } = data;
  const scenarios = await listScenarios({ projectId: id });

  return (
    <>
      <PageHeader
        back={{ href: "/projects", label: "Projects" }}
        title={project.name}
        badge={project.is_demo && <DemoBadge label="Demo project" />}
        description={project.description}
        actions={
          <>
            <EditProjectDialog project={project} application={application} />
            <DeleteButton
              url={`/api/projects/${project.id}`}
              redirectTo="/projects"
              title={`Delete ${project.name}?`}
              description="This permanently deletes the project's scenarios, synthetic users, runs, screenshots and findings."
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="size-4 text-primary" /> Authorized website
            </CardTitle>
          </CardHeader>
          <CardContent>
            {application ? (
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={application.base_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium break-all text-primary hover:underline"
                  >
                    {application.base_url} <ExternalLink className="size-3.5" />
                  </a>
                  <SiteCheckButton projectId={project.id} />
                </div>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Authorized domains</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {application.allowed_domains.map((d) => (
                        <span key={d} className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">
                          {d}
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Authorization</dt>
                    <dd className="mt-1 flex items-center gap-1.5">
                      <ShieldCheck className="size-4 text-emerald-600" />
                      Confirmed{application.authorized_by && ` by ${application.authorized_by}`}
                    </dd>
                  </div>
                  {application.test_account_notes && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Test account notes</dt>
                      <dd className="mt-1 text-muted-foreground">{application.test_account_notes}</dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No website connected. Edit the project to add one.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="size-4 text-primary" /> Synthetic users
            </CardTitle>
            <Link href={`/synthetic-users?projectId=${project.id}`} className="text-sm text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {syntheticUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No synthetic users yet.</p>
            ) : (
              <ul className="space-y-3">
                {syntheticUsers.slice(0, 5).map((u) => (
                  <li key={u.id} className="flex items-center gap-3">
                    <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />
                    <div className="min-w-0 text-sm">
                      <div className="truncate font-medium">{u.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{u.archetype}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/synthetic-users?projectId=${project.id}&generate=1`}
              className={buttonVariants({ variant: "outline", className: "mt-4 w-full" })}
            >
              <Plus /> Generate synthetic users
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="size-4 text-primary" /> Test scenarios
          </CardTitle>
          <Link href={`/scenarios/new?projectId=${project.id}`} className={buttonVariants({ size: "sm" })}>
            <Plus /> New scenario
          </Link>
        </CardHeader>
        <CardContent>
          {scenarios.length === 0 ? (
            <EmptyState icon={ListChecks} title="No scenarios" description="Define tasks and assign synthetic users." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {scenarios.map((s) => (
                <Link
                  key={s.id}
                  href={`/scenarios/${s.id}`}
                  className="rounded-lg border p-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
                >
                  <div className="flex items-center gap-2 font-medium">
                    {s.name} {s.is_demo && <DemoBadge />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{s.objective}</p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    {s.task_count} tasks · {s.synthetic_user_count} synthetic users · {s.run_count} runs
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Testing history</CardTitle>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No runs yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Scenario</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Success rate</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/runs/${r.id}`} className="font-medium hover:text-primary">
                        {formatDate(r.started_at ?? r.created_at)}
                      </Link>
                      {r.is_demo && <DemoBadge className="ml-2" />}
                    </TableCell>
                    <TableCell>{scenarios.find((s) => s.id === r.scenario_id)?.name ?? "—"}</TableCell>
                    <TableCell>
                      <RunStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{pct(r.metrics?.success_rate)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatDuration(r.metrics?.duration_ms)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
