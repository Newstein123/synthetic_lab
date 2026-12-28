"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Lock, MinusCircle, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { MAX_ROWS, type FoundOn, type LinkRow, type LinkState } from "@/lib/browser/link-utils";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const FILTERS = ["all", "broken", "unverified", "ok", "skipped"] as const;
type Filter = (typeof FILTERS)[number];

const STATE_STYLE: Record<LinkState, { icon: typeof CheckCircle2; className: string }> = {
  ok: { icon: CheckCircle2, className: "text-emerald-700" },
  broken: { icon: XCircle, className: "text-rose-700" },
  unverified: { icon: AlertTriangle, className: "text-amber-700" },
  skipped: { icon: MinusCircle, className: "text-muted-foreground" },
};
const ROW_TINT: Record<LinkState, string> = {
  ok: "",
  broken: "bg-rose-50/60",
  unverified: "bg-amber-50/50",
  skipped: "",
};

/**
 * Every link the check looked at, with a coloured status (icon and word too, so colour isn't
 * the only signal). Links open in a new tab so anyone can check them; skipped links don't,
 * because opening them could sign someone out or change data.
 */
export function LinkTable({ rows, signedInAs, actions }: { rows: LinkRow[]; signedInAs: string | null; actions?: React.ReactNode }) {
  const t = useMessages().linkChecks;
  const d = t.detail.table;
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, broken: 0, unverified: 0, ok: 0, skipped: 0 };
    for (const r of rows) c[r.state]++;
    return c;
  }, [rows]);
  const [filter, setFilter] = useState<Filter>(counts.broken > 0 ? "broken" : "all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "all" || r.state === filter) &&
        (!q || r.url.toLowerCase().includes(q) || r.found_on.some((f) => f.page.toLowerCase().includes(q) || f.text.toLowerCase().includes(q))),
    );
  }, [rows, filter, query]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const slice = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  function label(r: LinkRow) {
    if (r.state === "ok") return t.detail.table.state.ok;
    if (r.state === "skipped") return t.detail.table.state.skipped;
    if (r.state === "unverified") return t.detail.table.state.unverified;
    return t.problem[r.problem as keyof typeof t.problem] ?? t.detail.table.state.broken;
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{d.title}</h2>
          <p className="text-xs text-muted-foreground">{d.hint}</p>
        </div>
        {actions}
      </div>
      {signedInAs && (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          {fmt(d.signedInNote, { label: signedInAs })}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={d.filterLabel} className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setPage(0);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
              )}
            >
              {d.filter[f]} <span className="tabular-nums opacity-80">{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={d.search}
            aria-label={d.search}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm" data-testid="link-table">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">{d.columns.status}</th>
              <th className="px-4 py-2 font-medium">{d.columns.link}</th>
              <th className="px-4 py-2 font-medium">{d.columns.foundOn}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {slice.map((r) => {
              const { icon: Icon, className } = STATE_STYLE[r.state];
              const internal = r.kind !== "external";
              return (
                <tr key={`${r.state}:${r.kind}:${r.url}`} className={cn("align-top", ROW_TINT[r.state])} data-state={r.state}>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className={cn("inline-flex items-center gap-1.5 font-medium", className)}>
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {label(r)}
                    </span>
                    {r.status !== null && <span className="text-muted-foreground"> ({r.status})</span>}
                    {r.state === "skipped" && r.problem && (
                      <p className="text-xs text-muted-foreground">{t.detail.skippedReason[r.problem as keyof typeof t.detail.skippedReason] ?? r.problem}</p>
                    )}
                  </td>
                  <td className="max-w-md px-4 py-2">
                    {r.state === "skipped" ? (
                      <span className="break-all text-muted-foreground">{r.url}</span>
                    ) : (
                      <a href={r.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1 break-all hover:text-primary hover:underline">
                        {r.url} <ExternalLink className="mt-1 size-3 shrink-0" aria-hidden />
                      </a>
                    )}
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span>{t.kind[r.kind]}</span>
                      {signedInAs && internal && r.state !== "skipped" && (
                        <span className="inline-flex items-center gap-0.5" title={d.signedInRow}>
                          <Lock className="size-3" aria-hidden />
                          {d.signedInRow}
                        </span>
                      )}
                      {r.final_url && <span className="break-all">{fmt(d.endsAt, { url: r.final_url })}</span>}
                    </p>
                  </td>
                  <td className="px-4 py-2">
                    <FoundOnList found={r.found_on} />
                  </td>
                </tr>
              );
            })}
            {slice.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-sm text-muted-foreground">
                  {filter === "broken" && !query ? t.detail.allGood : d.none}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {shown.length > 0 &&
            fmt(d.showing, { from: current * PAGE_SIZE + 1, to: Math.min(shown.length, (current + 1) * PAGE_SIZE), total: shown.length })}
          {rows.length >= MAX_ROWS && ` · ${fmt(d.capped, { max: MAX_ROWS })}`}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
              {d.prev}
            </Button>
            <span className="tabular-nums">
              {current + 1} / {pages}
            </span>
            <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
              {d.next}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

export function FoundOnList({ found }: { found: FoundOn[] }) {
  const t = useMessages().linkChecks.detail;
  const shown = found.slice(0, 3);
  return (
    <ul className="space-y-0.5 text-xs">
      {shown.map((f) => (
        <li key={f.page} className="break-all">
          <a href={f.page} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">
            {pathOf(f.page)}
          </a>
          {f.text ? <span className="text-muted-foreground"> · “{f.text}”</span> : null}
        </li>
      ))}
      {found.length > shown.length && <li className="text-muted-foreground">{plural(t.morePages, found.length - shown.length)}</li>}
    </ul>
  );
}

function pathOf(url: string) {
  try {
    const u = new URL(url);
    return u.pathname + u.search || "/";
  } catch {
    return url;
  }
}
