"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, toastError } from "@/lib/api-client";
import { ProjectForm, type ProjectValues } from "./project-form";

export function ProjectActions({ project }: { project: ProjectValues & { id: string; status: string } }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const archived = project.status === "archived";

  async function toggleArchive() {
    try {
      await api(`/api/projects/${project.id}`, { method: "PATCH", body: { status: archived ? "active" : "archived" } });
      toast.success(archived ? "Project restored" : "Project archived");
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <Pencil /> Edit
      </Button>
      <Button variant="outline" onClick={toggleArchive}>
        {archived ? <ArchiveRestore /> : <Archive />} {archived ? "Restore" : "Archive"}
      </Button>
      {archived && (
        <DeleteButton
          url={`/api/projects/${project.id}`}
          title={`Delete ${project.name}?`}
          description="This permanently deletes the project with all its synthetic users, experiments, runs, reports and decisions."
          redirectTo="/projects"
        />
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
            <DialogDescription>Changes apply to future experiments. Past runs keep the context they used.</DialogDescription>
          </DialogHeader>
          {editing && <ProjectForm project={project} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
