"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMessages } from "@/i18n/client";
import type { ResponseRow } from "@/lib/db/types";
import { ResponseCard } from "./response-card";
import { AttemptCard, type StepView } from "./usability";

/** Shows the stored simulation response behind an evidence reference. */
export function EvidenceDialog({
  response,
  personaName,
  question,
  onClose,
  steps,
}: {
  response: ResponseRow | null;
  personaName: string;
  question: string;
  onClose: () => void;
  /** Usability runs: the recorded steps of this task attempt. */
  steps?: StepView[] | null;
}) {
  const t = useMessages().runs.evidence;
  return (
    <Dialog open={Boolean(response)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{steps ? t.attemptTitle : t.responseTitle}</DialogTitle>
          <DialogDescription>
            {steps ? t.attemptDescription : t.responseDescription}
          </DialogDescription>
        </DialogHeader>
        {response &&
          (steps ? (
            <AttemptCard response={response} personaName={personaName} task={question} steps={steps} highlight />
          ) : (
            <ResponseCard response={response} personaName={personaName} question={question} />
          ))}
      </DialogContent>
    </Dialog>
  );
}
