"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Download, ExternalLink, Info, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";
import { brokenCsv, linksCsv, type LinkProblem } from "@/lib/browser/link-utils";
import { formatDate } from "@/lib/format";
import type { LinkCheckDetail } from "@/lib/repo/link-checks";
import { cn } from "@/lib/utils";
import { LinkCheckStatus } from "./link-check-list";
import { FoundOnList, LinkTable } from "./link-table";

/** A link check: live progress while it runs, then broken links with where they were found. */
export function LinkCheckView({ initial }: { initial: LinkCheckDetail }) {
  const t = useMessages().linkChecks;
  const locale = useLocale();
  const router = useRouter();
  const [check, setCheck] = useState(initial);
  const [busy, setBusy] = useState(false);
  const active = check.status === "queued" || check.status === "running";

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(async () => {
      try {
        const next = await api<LinkCheckDetail>(`/api/link-checks/${check.id}`);
        setCheck(next);
        if (next.status !== "queued" && next.status !== "running") router.refresh();
      } catch {
        /* transient polling errors are ignored */
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [active, check.id, router]);

  async function cancel() {
    if (!window.confirm(t.detail.cancelConfirm)) return;
    setBusy(true);
    try {
      await api(`/api/link-checks/${check.id}/cancel`, { method: "POST" });
      toast.success(t.detail.cancelled);
      setCheck(await api<LinkCheckDetail>(`/api/link-checks/${check.id}`));
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function again() {
    setBusy(true);
    try {
      const { check: next } = await api<{ check: { id: string } }>(`/api/projects/${check.project_id}/link-checks`, {
        method: "POST",
        body: { start_url: check.start_url, login_id: check.session_id, max_pages: check.max_pages },
      });
      router.push(`/link-checks/${next.id}`);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  function downloadCsv() {
    const links = check.results?.links;
    const csv = links ? linksCsv(links) : brokenCsv(check.results?.broken ?? []);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `link-check-${check.check_number}-${links ? "links" : "broken"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const r = check.results;
  const who = check.login_label ? fmt(t.detail.savedLogin, { label: check.login_label }) : t.detail.signedOut;
  const project = check.projects;
  return (
    <>
      <PageHeader
        title={fmt(t.checkLabel, { number: check.check_number })}
        badge={<LinkCheckStatus status={check.status} />}
        description={
          <>
            {check.start_url} · {fmt(t.detail.as, { who })} · {fmt(t.detail.started, { date: formatDate(check.created_at, locale) })}
          </>
        }
        back={project ? { href: `/projects/${project.id}`, label: project.name } : undefined}
        actions={
          active ? (
            <Button variant="outline" onClick={cancel} disabled={busy}>
              <Ban /> {t.detail.cancel}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={again} disabled={busy}>
                <RotateCcw /> {t.detail.runAgain}
              </Button>
              <DeleteButton
                url={`/api/link-checks/${check.id}`}
                title={t.detail.deleteTitle}
                description={t.detail.deleteDescription}
                label={t.detail.delete}
                redirectTo={project ? `/projects/${project.id}` : "/link-checks"}
              />
            </>
          )
        }
      />

      {active && (
        <p className="mb-4 flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm text-primary" role="status">
          <Loader2 className="size-4 animate-spin" />
          {check.status === "queued" ? t.detail.queued : fmt(t.detail.progress, { pages: check.pages_checked, links: check.links_checked })}
        </p>
      )}
      {check.status === "failed" && check.error && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{check.error}</p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label={t.detail.stats.pages} value={check.pages_checked} />
        <Stat label={t.detail.stats.links} value={r?.links ? r.links.filter((l) => l.state !== "skipped").length : check.links_checked} />
        <Stat label={t.detail.stats.broken} value={r ? r.broken.length : check.broken_count} tone={(r?.broken.length ?? check.broken_count) > 0 ? "bad" : "good"} />
        <Stat label={t.detail.stats.unverified} value={r?.unverified.length ?? "—"} />
        <Stat label={t.detail.stats.redirects} value={r?.redirects.length ?? "—"} />
      </div>

      {check.stop_reason && !active && (
        <p className="mb-6 flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          {fmt(t.detail.stop[check.stop_reason as keyof typeof t.detail.stop] ?? check.stop_reason, { max: check.max_pages })}
        </p>
      )}

      {r && (
        <div className="space-y-6">
          {r.links ? (
            <LinkTable
              rows={r.links}
              signedInAs={check.login_label}
              actions={
                r.links.length > 0 && (
                  <Button variant="outline" size="sm" onClick={downloadCsv}>
                    <Download /> {t.detail.csvAll}
                  </Button>
                )
              }
            />
          ) : (
            // Checks made before the full link table: broken links only.
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">{t.detail.brokenTitle}</h2>
                {r.broken.length > 0 && (
                  <Button variant="outline" size="sm" onClick={downloadCsv}>
                    <Download /> {t.detail.csv}
                  </Button>
                )}
              </div>
              {r.broken.length ? (
                <ProblemTable problems={r.broken} />
              ) : (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-emerald-700">{t.detail.allGood}</p>
              )}
            </section>
          )}

          {!r.links && r.unverified.length > 0 && (
            <Collapsible title={t.detail.unverifiedTitle} count={r.unverified.length} hint={t.detail.unverifiedHint}>
              <ProblemTable problems={r.unverified} />
            </Collapsible>
          )}
          {r.redirects.length > 0 && (
            <Collapsible title={t.detail.redirectsTitle} count={r.redirects.length} hint={t.detail.redirectsHint}>
              <ul className="divide-y rounded-xl border bg-card text-xs">
                {r.redirects.map((x) => (
                  <li key={x.url} className="space-y-1 px-4 py-2">
                    {x.chain.map((u, i) => (
                      <p key={i} className={cn("break-all", i === 0 ? "font-medium" : "pl-4 text-muted-foreground")}>
                        {i > 0 && "→ "}
                        {u}
                      </p>
                    ))}
                    <FoundOnList found={x.found_on} />
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
          {!r.links && r.skipped.length > 0 && (
            <Collapsible title={t.detail.skippedTitle} count={r.skipped.length} hint={t.detail.skippedHint}>
              <ul className="divide-y rounded-xl border bg-card text-xs">
                {r.skipped.map((s) => (
                  <li key={s.url} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                    <span className="break-all">{s.url}</span>
                    <span className="text-muted-foreground">{t.detail.skippedReason[s.reason]}</span>
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
        </div>
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className={cn("text-2xl font-semibold tabular-nums", tone === "bad" && "text-rose-700", tone === "good" && "text-emerald-700")}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Collapsible({ title, count, hint, children }: { title: string; count: number; hint: string; children: React.ReactNode }) {
  return (
    <details className="group space-y-3">
      <summary className="cursor-pointer font-semibold">
        {title} <span className="font-normal text-muted-foreground">({count})</span>
      </summary>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {children}
    </details>
  );
}

function ProblemTable({ problems }: { problems: LinkProblem[] }) {
  const t = useMessages().linkChecks;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm" data-testid="broken-links">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">{t.detail.columns.url}</th>
            <th className="px-4 py-2 font-medium">{t.detail.columns.problem}</th>
            <th className="px-4 py-2 font-medium">{t.detail.columns.foundOn}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {problems.map((p) => (
            <tr key={`${p.kind}:${p.url}`} className="align-top">
              <td className="max-w-md px-4 py-2">
                <a href={p.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1 break-all hover:text-primary">
                  {p.url} <ExternalLink className="mt-1 size-3 shrink-0" />
                </a>
                <p className="text-xs text-muted-foreground">{t.kind[p.kind]}</p>
              </td>
              <td className="px-4 py-2 whitespace-nowrap">
                <span className="font-medium text-rose-700">{t.problem[p.problem as keyof typeof t.problem] ?? p.problem}</span>
                {p.status !== null && <span className="text-muted-foreground"> ({p.status})</span>}
              </td>
              <td className="px-4 py-2">
                <FoundOnList found={p.found_on} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
