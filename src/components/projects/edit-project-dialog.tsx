"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ApplicationRow, ProjectRow } from "@/lib/db/types";
import { ProjectForm } from "./project-form";

export function EditProjectDialog({ project, application }: { project: ProjectRow; application: ApplicationRow | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil /> Edit
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
          </DialogHeader>
          <ProjectForm project={project} application={application} onSaved={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
