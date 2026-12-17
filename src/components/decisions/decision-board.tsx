"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { ImportanceBadge } from "@/components/badges";
import { DecisionDialog, type DecisionDraft } from "@/components/decision-dialog";
import { DeleteButton } from "@/components/delete-button";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, toastError } from "@/lib/api-client";
import { DECISION_STATUS_LABELS, DECISION_STATUSES } from "@/lib/domain";

export interface DecisionItem extends DecisionDraft {
  id: string;
  is_demo: boolean;
  project_name: string;
  finding: { id: string; title: string; run_id: string } | null;
}

export function DecisionBoard({
  decisions,
  projects,
  defaultProjectId,
}: {
  decisions: DecisionItem[];
  projects: { id: string; name: string }[];
  defaultProjectId: string | null;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DecisionDraft | null>(null);
  const [status, setStatus] = useState<string>("all");
  const shown = decisions.filter((d) => status === "all" || d.status === status);

  async function updateStatus(id: string, next: string) {
    try {
      await api(`/api/decisions/${id}`, { method: "PATCH", body: { status: next } });
      toast.success(`Marked ${DECISION_STATUS_LABELS[next as keyof typeof DECISION_STATUS_LABELS].toLowerCase()}`);
      router.refresh();
    } catch (err) {
      toastError(err);
    }
  }

  const newDraft = (): DecisionDraft | null => {
    const projectId = defaultProjectId ?? projects[0]?.id;
    if (!projectId) return null;
    return { project_id: projectId, finding_id: null, title: "", description: "", next_step: "", priority: "medium", status: "not_started" };
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Status</span>
          <div className="w-44">
            <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="all">All ({decisions.length})</option>
              {DECISION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DECISION_STATUS_LABELS[s]} ({decisions.filter((d) => d.status === s).length})
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <Button onClick={() => setDialog(newDraft())} disabled={!projects.length}>
          <Plus /> New decision
        </Button>
      </div>

      {decisions.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No decisions yet"
          description="Open a simulation run or report and use “Create decision” on a finding, or add one manually."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Supporting finding</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead className="w-44">Status</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((d) => (
                <TableRow key={d.id} className="align-top">
                  <TableCell className="max-w-96 whitespace-normal">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      {d.title}
                      {d.is_demo && <DemoBadge />}
                    </div>
                    {d.description && <p className="mt-0.5 text-xs text-muted-foreground">{d.description}</p>}
                    {d.next_step && (
                      <p className="mt-1 text-xs">
                        <span className="font-medium">Next step:</span> {d.next_step}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-muted-foreground">{d.project_name}</p>
                  </TableCell>
                  <TableCell className="max-w-64 whitespace-normal text-sm">
                    {d.finding ? (
                      <Link href={`/runs/${d.finding.run_id}`} className="hover:text-primary hover:underline">
                        {d.finding.title}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Not linked</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <ImportanceBadge level={d.priority} />
                  </TableCell>
                  <TableCell>
                    <NativeSelect value={d.status} onChange={(e) => updateStatus(d.id, e.target.value)} aria-label={`Status of ${d.title}`}>
                      {DECISION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {DECISION_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </NativeSelect>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon-sm" variant="outline" aria-label={`Edit ${d.title}`} onClick={() => setDialog(d)}>
                        <Pencil />
                      </Button>
                      <DeleteButton size="icon-sm" url={`/api/decisions/${d.id}`} title="Delete this decision?" description={d.title} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <DecisionDialog
        open={Boolean(dialog)}
        onOpenChange={(o) => !o && setDialog(null)}
        draft={dialog}
        findingTitle={decisions.find((d) => d.id === dialog?.id)?.finding?.title}
      />
    </>
  );
}
