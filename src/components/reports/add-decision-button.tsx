"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ClipboardPlus } from "lucide-react";
import { DecisionDialog, type DecisionDraft } from "@/components/decision-dialog";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import type { DECISION_STATUSES } from "@/lib/domain";

/**
 * Turns a report item (recommended action or validation step) into a Decision Center action,
 * prefilled and linked to its finding. Once tracked, shows the decision's current status instead.
 */
export function AddDecisionButton({
  draft,
  findingTitle,
  tracked,
}: {
  draft: DecisionDraft;
  findingTitle?: string;
  tracked?: (typeof DECISION_STATUSES)[number];
}) {
  const messages = useMessages();
  const t = messages.reports;
  const [open, setOpen] = useState(false);
  if (tracked) {
    return (
      <Link
        href={`/decisions?project=${draft.project_id}`}
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:underline print:hidden"
      >
        <Check className="size-3" /> {fmt(t.inDecisionCenter, { status: messages.domain.decisionStatus[tracked] })}
      </Link>
    );
  }
  return (
    <>
      <Button type="button" size="xs" variant="outline" className="print:hidden" onClick={() => setOpen(true)}>
        <ClipboardPlus /> {t.addToDecisionCenter}
      </Button>
      <DecisionDialog open={open} onOpenChange={setOpen} draft={draft} findingTitle={findingTitle} />
    </>
  );
}
