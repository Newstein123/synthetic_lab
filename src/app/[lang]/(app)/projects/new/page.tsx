import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProjectForm } from "@/components/projects/project-form";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/server";
import { requireSession } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).projects.newPage.metaTitle };
}

export default async function NewProjectPage() {
  await requireSession();
  const t = (await getMessages()).projects;
  return (
    <>
      <PageHeader
        title={t.newPage.title}
        description={t.newPage.description}
        back={{ href: "/projects", label: t.title }}
      />
      <Card className="max-w-3xl p-6">
        <ProjectForm />
      </Card>
    </>
  );
}
