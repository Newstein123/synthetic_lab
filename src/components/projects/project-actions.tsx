"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import { ProjectForm, type ProjectValues } from "./project-form";

export function ProjectActions({ project }: { project: ProjectValues & { id: string; status: string } }) {
  const t = useMessages().projects.actions;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const archived = project.status === "archived";

  async function toggleArchive() {
    try {
      await api(`/api/projects/${project.id}`, { method: "PATCH", body: { status: archived ? "active" : "archived" } });
      toast.success(archived ? t.restoredToast : t.archivedToast);
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <Pencil /> {t.edit}
      </Button>
      <Button variant="outline" onClick={toggleArchive}>
        {archived ? <ArchiveRestore /> : <Archive />} {archived ? t.restore : t.archive}
      </Button>
      {archived && (
        <DeleteButton
          url={`/api/projects/${project.id}`}
          title={fmt(t.deleteTitle, { name: project.name })}
          description={t.deleteDescription}
          redirectTo="/projects"
        />
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t.editTitle}</DialogTitle>
            <DialogDescription>{t.editDescription}</DialogDescription>
          </DialogHeader>
          {editing && <ProjectForm project={project} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
