import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { ScenarioBuilder } from "@/components/scenarios/scenario-builder";
import { listProjects } from "@/lib/repo/projects";
import { listSyntheticUsers } from "@/lib/repo/synthetic-users";
import { getIntegrationStatus } from "@/lib/status";

export const metadata = { title: "New scenario" };

export default async function NewScenarioPage(props: PageProps<"/scenarios/new">) {
  await connection();
  const sp = await props.searchParams;
  const [projects, users, status] = await Promise.all([listProjects(), listSyntheticUsers(), getIntegrationStatus()]);
  return (
    <>
      <PageHeader title="New test scenario" back={{ href: "/scenarios", label: "Test Scenarios" }} />
      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">Create a project first.</p>
      ) : (
        <ScenarioBuilder
          projects={projects}
          syntheticUsers={users}
          defaultProjectId={typeof sp.projectId === "string" ? sp.projectId : undefined}
          geminiConfigured={status.gemini.configured}
        />
      )}
    </>
  );
}
