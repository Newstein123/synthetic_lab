"use client";

import { ArrowRight, FileText, ListOrdered, Play } from "lucide-react";
import { useMessages } from "@/i18n/client";

/** Three-step explainer: what a flow is, in one glance. */
export function FlowHowItWorks() {
  const t = useMessages().flows.how;
  const items = [
    { icon: ListOrdered, title: t.pickTitle, text: t.pickText },
    { icon: Play, title: t.runTitle, text: t.runText },
    { icon: FileText, title: t.summaryTitle, text: t.summaryText },
  ];
  return (
    <ol className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
      {items.map((it, i) => (
        <li key={it.title} className="contents">
          {i > 0 && <ArrowRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden />}
          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <it.icon className="size-4" />
            </div>
            <div>
              <p className="text-sm font-medium">
                {i + 1}. {it.title}
              </p>
              <p className="text-xs text-muted-foreground">{it.text}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
