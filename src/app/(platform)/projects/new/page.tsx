import { PageHeader } from "@/components/page-header";
import { ProjectForm } from "@/components/projects/project-form";

export const metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <>
      <PageHeader
        title="New testing project"
        description="Connect a website you own or are explicitly authorized to test. Synthetic users will only browse within its authorized domains."
        back={{ href: "/projects", label: "Projects" }}
      />
      <ProjectForm />
    </>
  );
}
