"use client";

import { AlertTriangle } from "lucide-react";
import { SyntheticBadge } from "@/components/badges";
import { PersonaAvatar } from "@/components/persona-avatar";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import type { ResponseFlag, ResponseRow } from "@/lib/db/types";
import { cn } from "@/lib/utils";

const SENTIMENT: Record<string, string> = {
  positive: "bg-emerald-50 text-emerald-700",
  neutral: "bg-slate-100 text-slate-700",
  negative: "bg-rose-50 text-rose-700",
  mixed: "bg-amber-50 text-amber-800",
};

export function ResponseCard({
  response,
  personaName,
  question,
  highlight,
  compact,
}: {
  response: ResponseRow;
  personaName: string;
  question?: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  const t = useMessages().runs.response;
  const sentiments: Record<string, string> = t.sentiment;
  const confidences: Record<string, string> = t.confidence;
  const flagLabels: Record<string, string> = t.flags;
  const flags = (response.flags as ResponseFlag[] | null) ?? [];
  return (
    <div
      id={`response-${response.id}`}
      className={cn("space-y-2.5 rounded-xl border bg-card p-4 text-sm", highlight && "ring-2 ring-primary")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <PersonaAvatar name={personaName} seed={response.synthetic_user_id ?? personaName} size="sm" />
        <span className="font-medium">{personaName}</span>
        <SyntheticBadge />
        <span className="font-mono text-[11px] text-muted-foreground">Q{response.question_position + 1}</span>
        {response.sentiment && (
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", SENTIMENT[response.sentiment])}>
            {sentiments[response.sentiment] ?? response.sentiment}
          </span>
        )}
      </div>
      {question && <p className="text-xs text-muted-foreground">{question}</p>}

      {response.status === "completed" ? (
        <>
          <blockquote className="border-l-2 border-primary/40 pl-3 leading-relaxed">{response.response}</blockquote>
          {!compact && (
            <>
              {response.concerns.length > 0 && (
                <p className="text-xs">
                  <span className="font-medium text-muted-foreground">{t.concerns}</span>
                  {response.concerns.join(" · ")}
                </p>
              )}
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{t.reasoningAndTraits}</summary>
                <div className="mt-2 space-y-1.5">
                  <p>{response.reasoning}</p>
                  <p>
                    <span className="font-medium text-muted-foreground">{t.traitsCited}</span>
                    {response.relevant_traits.join(" · ")}
                  </p>
                  <p className="text-muted-foreground">
                    {t.confidenceLabel}{" "}
                    <span className="capitalize">
                      {response.self_reported_confidence ? (confidences[response.self_reported_confidence] ?? response.self_reported_confidence) : null}
                    </span>{" "}
                    {t.confidenceNote} · {response.model} · {response.prompt_version}
                  </p>
                </div>
              </details>
            </>
          )}
          {response.stimulus_refs.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {plural(t.reactingTo, response.stimulus_refs.length)}{" "}
              <span className="font-mono font-semibold text-primary">{response.stimulus_refs.join(", ")}</span>
            </p>
          )}
          {response.missing_information && (
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-700">
              <span className="font-medium">{t.lackedInformation}</span> {response.missing_information}
            </p>
          )}
          {flags.filter((f) => f.code !== "missing_information").length > 0 && (
            <ul className="space-y-1">
              {flags
                .filter((f) => f.code !== "missing_information")
                .map((f, i) => (
                  <li key={i} className="flex gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      <strong>{flagLabels[f.code] ?? f.code}:</strong> {f.message}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </>
      ) : response.status === "failed" ? (
        <p className="text-xs text-destructive">{fmt(t.failedAfter, { count: response.attempts, error: response.error ?? "" })}</p>
      ) : (
        <p className="text-xs text-muted-foreground">{response.status === "running" ? t.simulating : t.waiting}</p>
      )}
    </div>
  );
}
