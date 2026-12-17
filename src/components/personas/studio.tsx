"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Sparkles, Users } from "lucide-react";
import { DeleteButton } from "@/components/delete-button";
import { EmptyState } from "@/components/empty-state";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { GenerateDialog } from "./generate-dialog";
import { PersonaCard, type PersonaLike } from "./persona-card";
import { PersonaEditor } from "./persona-editor";

interface StudioProps {
  projects: { id: string; name: string }[];
  project: { id: string; name: string; target_audience: string; industry: string; target_market: string };
  personas: (PersonaLike & { id: string })[];
  warnings: Record<string, string>;
  aiEnabled: boolean;
}

export function PersonaStudio({ projects, project, personas, warnings, aiEnabled }: StudioProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<PersonaLike | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);

  const openEditor = (p: PersonaLike | null) => {
    setEditing(p);
    setEditorOpen(true);
  };

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label htmlFor="studio-project" className="text-sm text-muted-foreground">
            Project
          </label>
          <div className="w-64">
            <NativeSelect id="studio-project" value={project.id} onChange={(e) => router.push(`/synthetic-users?project=${e.target.value}`)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => openEditor(null)}>
            <Plus /> Create manually
          </Button>
          <Button onClick={() => setGenerateOpen(true)}>
            <Sparkles /> Generate with AI
          </Button>
        </div>
      </div>

      {personas.length === 0 ? (
        <EmptyState
          icon={Users}
          title={`No synthetic users in ${project.name} yet`}
          description="Generate a diverse set of customer profiles with AI, or create them by hand. You need at least one to run an experiment."
          action={
            <Button onClick={() => setGenerateOpen(true)}>
              <Sparkles /> Generate with AI
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {personas.map((p) => (
            <PersonaCard
              key={p.id}
              persona={p}
              warning={warnings[p.id]}
              actions={
                <>
                  <Button size="sm" variant="outline" onClick={() => openEditor(p)}>
                    <Pencil /> Edit
                  </Button>
                  <DeleteButton
                    size="sm"
                    url={`/api/synthetic-users/${p.id}`}
                    title={`Delete ${p.name}?`}
                    description="The profile is removed from this project and from draft experiments. Past simulation runs keep the frozen snapshot they used."
                  />
                </>
              }
            />
          ))}
        </div>
      )}

      <PersonaEditor open={editorOpen} onOpenChange={setEditorOpen} persona={editing} projectId={project.id} aiEnabled={aiEnabled} />
      <GenerateDialog open={generateOpen} onOpenChange={setGenerateOpen} project={project} aiEnabled={aiEnabled} />
    </>
  );
}
