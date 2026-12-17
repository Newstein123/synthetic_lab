import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProjectForm } from "@/components/projects/project-form";
import { Card } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="New research project"
        description="The more context you give, the more grounded your synthetic customers and simulations will be."
        back={{ href: "/projects", label: "Projects" }}
      />
      <Card className="max-w-3xl p-6">
        <ProjectForm />
      </Card>
    </>
  );
}
