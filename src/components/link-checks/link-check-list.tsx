"use client";

import Link from "next/link";
import { Ban, CheckCircle2, CircleDashed, KeyRound, Loader2, TriangleAlert, XCircle } from "lucide-react";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface LinkCheckListEntry {
  id: string;
  check_number: number;
  status: string;
  start_url: string;
  login_label: string | null;
  pages_checked: number;
  links_checked: number;
  broken_count: number;
  created_at: string;
  projects: { id: string; name: string } | null;
}

const STATUS: Record<string, { cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  queued: { cls: "bg-slate-100 text-slate-700", icon: CircleDashed },
  running: { cls: "bg-indigo-100 text-indigo-700", icon: Loader2 },
  completed: { cls: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
  failed: { cls: "bg-red-100 text-red-700", icon: XCircle },
  cancelled: { cls: "bg-slate-200 text-slate-700", icon: Ban },
};

export function LinkCheckStatus({ status }: { status: string }) {
  const t = useMessages().linkChecks.status;
  const s = STATUS[status] ?? STATUS.queued;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", s.cls)}>
      <s.icon className={cn("size-3", status === "running" && "animate-spin")} />
      {t[status as keyof typeof t] ?? status}
    </span>
  );
}

/** The broken-link count, red when there are any; only meaningful once the check has run. */
export function BrokenCount({ count, status }: { count: number; status: string }) {
  const t = useMessages().linkChecks;
  if (status === "queued" || status === "failed") return null;
  return count > 0 ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
      <TriangleAlert className="size-3.5" /> {plural(t.brokenCount, count)}
    </span>
  ) : status === "completed" ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
      <CheckCircle2 className="size-3.5" /> {t.noneBroken}
    </span>
  ) : null;
}

export function LinkCheckList({ checks, showProject = true }: { checks: LinkCheckListEntry[]; showProject?: boolean }) {
  const t = useMessages().linkChecks;
  const locale = useLocale();
  return (
    <ul className="divide-y rounded-xl border bg-card text-sm" data-testid="link-check-list">
      {checks.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0">
            <Link href={`/link-checks/${c.id}`} className="font-medium hover:text-primary">
              {fmt(t.checkLabel, { number: c.check_number })}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              {showProject && c.projects && <>{c.projects.name} · </>}
              {c.start_url}
              {c.login_label && (
                <>
                  {" · "}
                  <KeyRound className="inline size-3" /> {c.login_label}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <BrokenCount count={c.broken_count} status={c.status} />
            <span className="text-xs text-muted-foreground">{fmt(t.pagesLinks, { pages: c.pages_checked, links: c.links_checked })}</span>
            <span className="text-xs text-muted-foreground">{formatDate(c.created_at, locale)}</span>
            <LinkCheckStatus status={c.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
