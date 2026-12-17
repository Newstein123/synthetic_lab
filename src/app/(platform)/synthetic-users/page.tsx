import { connection } from "next/server";
import { StudioClient } from "@/components/synthetic-users/studio-client";
import { listProjects } from "@/lib/repo/projects";
import { listSyntheticUsers } from "@/lib/repo/synthetic-users";
import { getIntegrationStatus } from "@/lib/status";

export const metadata = { title: "Synthetic Users" };

export default async function SyntheticUsersPage(props: PageProps<"/synthetic-users">) {
  await connection();
  const sp = await props.searchParams;
  const projectId = typeof sp.projectId === "string" ? sp.projectId : undefined;
  const [users, projects, status] = await Promise.all([
    listSyntheticUsers(),
    listProjects(),
    getIntegrationStatus(),
  ]);
  return (
    <StudioClient
      users={users}
      projects={projects.map((p) => ({ id: p.id, name: p.name, description: p.description }))}
      initialProjectId={projectId ?? "all"}
      openGenerate={sp.generate === "1"}
      geminiConfigured={status.gemini.configured}
    />
  );
}
