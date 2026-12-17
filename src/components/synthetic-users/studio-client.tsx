"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { NativeSelect } from "@/components/native-select";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, toastError } from "@/lib/api-client";
import type { SyntheticUserRow } from "@/lib/db/types";
import { GenerateDialog } from "./generate-dialog";
import { PersonaCard } from "./persona-card";
import { PersonaEditor } from "./persona-editor";

export function StudioClient({
  users,
  projects,
  initialProjectId,
  openGenerate,
  geminiConfigured,
}: {
  users: SyntheticUserRow[];
  projects: { id: string; name: string; description: string }[];
  initialProjectId: string;
  openGenerate: boolean;
  geminiConfigured: boolean;
}) {
  const router = useRouter();
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [generateOpen, setGenerateOpen] = useState(openGenerate);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SyntheticUserRow | null>(null);
  const [deleting, setDeleting] = useState<SyntheticUserRow | null>(null);

  const filtered = useMemo(
    () =>
      projectFilter === "all"
        ? users
        : projectFilter === "library"
          ? users.filter((u) => !u.project_id)
          : users.filter((u) => u.project_id === projectFilter),
    [users, projectFilter],
  );
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "Shared library";
  const scopedProjectId = projectFilter === "all" || projectFilter === "library" ? null : projectFilter;

  async function duplicate(u: SyntheticUserRow) {
    try {
      await api(`/api/synthetic-users/${u.id}/duplicate`, { method: "POST" });
      toast.success(`Duplicated ${u.name}`);
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/synthetic-users/${deleting.id}`, { method: "DELETE" });
      toast.success("Deleted");
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <>
      <PageHeader
        title="Synthetic User Studio"
        description="Create reusable synthetic users. Each profile carries its own behavior instructions and testing objectives, which steer how the browser agent acts."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              <Plus /> Create manually
            </Button>
            <Button onClick={() => setGenerateOpen(true)}>
              <Sparkles /> Generate with AI
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-64">
          <NativeSelect value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Filter by project">
            <option value="all">All projects</option>
            <option value="library">Shared library</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <p className="text-sm text-muted-foreground">
          {filtered.length} profile{filtered.length === 1 ? "" : "s"}
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No synthetic users"
          description="Generate a set of distinct profiles with AI or create one manually."
          action={
            <Button onClick={() => setGenerateOpen(true)}>
              <Sparkles /> Generate with AI
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((u) => (
            <PersonaCard
              key={u.id}
              persona={u}
              projectName={projectFilter === "all" ? projectName(u.project_id) : undefined}
              onEdit={() => {
                setEditing(u);
                setEditorOpen(true);
              }}
              onDuplicate={() => duplicate(u)}
              onDelete={() => setDeleting(u)}
            />
          ))}
        </div>
      )}

      <PersonaEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        persona={editing}
        projects={projects}
        defaultProjectId={scopedProjectId}
        geminiConfigured={geminiConfigured}
      />
      <GenerateDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        projects={projects}
        defaultProjectId={scopedProjectId}
        geminiConfigured={geminiConfigured}
      />
      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              The profile is removed from all scenarios. Past run results that reference it are kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
