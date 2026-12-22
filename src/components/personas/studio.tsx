"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Sparkles, Users } from "lucide-react";
import { DeleteButton } from "@/components/delete-button";
import { EmptyState } from "@/components/empty-state";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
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
  const t = useMessages().personas;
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
            {t.project}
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
            <Plus /> {t.createManually}
          </Button>
          <Button onClick={() => setGenerateOpen(true)}>
            <Sparkles /> {t.generateWithAi}
          </Button>
        </div>
      </div>

      {personas.length === 0 ? (
        <EmptyState
          icon={Users}
          title={fmt(t.emptyTitle, { project: project.name })}
          description={t.emptyDescription}
          action={
            <Button onClick={() => setGenerateOpen(true)}>
              <Sparkles /> {t.generateWithAi}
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
                    <Pencil /> {t.edit}
                  </Button>
                  <DeleteButton
                    size="sm"
                    url={`/api/synthetic-users/${p.id}`}
                    title={fmt(t.deleteTitle, { name: p.name })}
                    description={t.deleteDescription}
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
