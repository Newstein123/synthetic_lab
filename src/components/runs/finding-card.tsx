"use client";

import { ClipboardPlus, Users } from "lucide-react";
import { FindingTypeBadge, ImportanceBadge, LayerTag } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import type { FindingRow } from "@/lib/db/types";

export interface EvidenceRef {
  responseId: string;
  label: string;
}

export function FindingCard({
  finding,
  index,
  evidence,
  onEvidence,
  onDecision,
  decisionCount,
}: {
  finding: FindingRow;
  index?: number;
  evidence: EvidenceRef[];
  onEvidence: (responseId: string) => void;
  onDecision?: () => void;
  decisionCount?: number;
}) {
  const t = useMessages().runs.finding;
  const levels: Record<string, string> = t.importanceLevel;
  const participants = finding.persona_snapshot_ids.length;
  return (
    <article id={`finding-${finding.id}`} className="space-y-3 rounded-xl border bg-card p-5 print:break-inside-avoid">
      <div className="flex flex-wrap items-center gap-2">
        {index !== undefined && <span className="font-mono text-xs text-muted-foreground">F{index + 1}</span>}
        <FindingTypeBadge type={finding.type} />
        <ImportanceBadge level={finding.importance} label={fmt(t.importance, { level: levels[finding.importance] ?? finding.importance })} />
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Users className="size-3" /> {plural(t.participants, participants)}
        </span>
        {finding.source === "rule" && <LayerTag kind="rule" />}
      </div>
      <h3 className="font-semibold">{finding.title}</h3>

      <div className="space-y-2 text-sm">
        <div className="space-y-1">
          <LayerTag kind={finding.source === "rule" ? "rule" : "observation"} />
          <p>{finding.observation}</p>
        </div>
        {finding.interpretation && (
          <div className="space-y-1">
            <LayerTag kind="interpretation" />
            <p className="text-muted-foreground">{finding.interpretation}</p>
          </div>
        )}
        {finding.recommendation && (
          <div className="space-y-1">
            <LayerTag kind="recommendation" />
            <p>{finding.recommendation}</p>
          </div>
        )}
      </div>

      {participants === 1 && finding.type !== "data_quality" && finding.type !== "gap" && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          {t.singleParticipant}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t.evidence}</span>
        {evidence.map((e) => (
          <button
            key={e.responseId}
            type="button"
            onClick={() => onEvidence(e.responseId)}
            className="rounded-md border bg-muted/50 px-1.5 py-0.5 text-[11px] hover:border-primary hover:text-primary print:border-0"
          >
            {e.label}
          </button>
        ))}
      </div>
      {onDecision && (
        <div className="flex items-center gap-2 print:hidden">
          <Button size="sm" variant="outline" onClick={onDecision}>
            <ClipboardPlus /> {t.createDecision}
          </Button>
          {decisionCount ? <span className="text-xs text-muted-foreground">{plural(t.decisionsLinked, decisionCount)}</span> : null}
        </div>
      )}
    </article>
  );
}
