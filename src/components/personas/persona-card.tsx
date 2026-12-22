import { AlertTriangle } from "lucide-react";
import { SourceBadge, SyntheticBadge } from "@/components/badges";
import { DemoBadge } from "@/components/demo";
import { PersonaAvatar } from "@/components/persona-avatar";
import { Card } from "@/components/ui/card";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import type { PersonaProfile } from "@/lib/domain";
import { cn } from "@/lib/utils";

export type PersonaLike = PersonaProfile & {
  id?: string;
  version?: number;
  source?: string;
  is_demo?: boolean;
};

/**
 * Localizes a similarity reason from findSimilarPersonas (src/lib/research/diversity.ts), which is produced in English.
 * Unknown reasons are returned unchanged.
 */
export function similarityReason(t: { reasonShare: string; reasonIdentical: string }, reason: string) {
  const share = /^share (\d+)% of their motivations, pain points and preferences$/.exec(reason);
  if (share) return fmt(t.reasonShare, { percent: share[1] });
  if (reason === "have identical experience, technical knowledge and budget sensitivity, with overlapping motivations") return t.reasonIdentical;
  return reason;
}

function Level({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted px-2 py-1">
      <div className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-xs font-medium capitalize">{value}</div>
    </div>
  );
}

export function PersonaCard({
  persona,
  warning,
  actions,
  selectable,
  selected,
  onToggle,
}: {
  persona: PersonaLike;
  warning?: string;
  actions?: React.ReactNode;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
}) {
  const messages = useMessages();
  const t = messages.personas;
  const d = messages.domain;
  const body = (
    <Card
      className={cn(
        "h-full gap-3 p-5",
        selectable && "cursor-pointer transition-shadow hover:shadow-md",
        selectable && selected && "ring-2 ring-primary",
        selectable && !selected && "opacity-60",
      )}
    >
      <div className="flex items-start gap-3">
        <PersonaAvatar name={persona.name} seed={persona.id ?? persona.name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{persona.name}</h3>
          <p className="truncate text-sm text-muted-foreground">
            {persona.occupation || t.occupationNotSet}
            {persona.age_range && ` · ${persona.age_range}`}
          </p>
        </div>
        {selectable && (
          <input type="checkbox" checked={selected} readOnly aria-label={fmt(t.selectPersona, { name: persona.name })} className="mt-1 size-4 accent-primary" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <SyntheticBadge />
        {persona.is_demo ? <DemoBadge /> : persona.source && <SourceBadge source={persona.source} />}
        {persona.version && persona.version > 1 && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">v{persona.version}</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <Level label={t.experienceShort} value={d.experienceLevel[persona.experience_level] ?? persona.experience_level} />
        <Level label={t.techShort} value={d.level[persona.technical_knowledge] ?? persona.technical_knowledge} />
        <Level label={t.budgetShort} value={d.level[persona.budget_sensitivity] ?? persona.budget_sensitivity} />
      </div>
      {persona.background && <p className="line-clamp-3 text-sm text-muted-foreground">{persona.background}</p>}
      <dl className="space-y-2 text-sm">
        {(
          [
            [t.motivations, persona.motivations],
            [t.painPoints, persona.pain_points],
            [t.decisionFactors, persona.decision_factors],
          ] as const
        ).map(([label, items]) =>
          items.length ? (
            <div key={label}>
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="line-clamp-2">{items.join(" · ")}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {warning && (
        <p className="flex gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {warning}
        </p>
      )}
      {actions && <div className="mt-auto flex flex-wrap gap-2 pt-1">{actions}</div>}
    </Card>
  );
  return selectable ? (
    <div role="button" tabIndex={0} onClick={onToggle} onKeyDown={(e) => (e.key === " " || e.key === "Enter") && onToggle?.()}>
      {body}
    </div>
  ) : (
    body
  );
}
