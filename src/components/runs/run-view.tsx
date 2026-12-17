"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  FileText,
  Gauge,
  Loader2,
  RefreshCw,
  Square,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { RunStatusBadge } from "@/components/badges";
import { DemoBadge, DemoBanner } from "@/components/demo";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, toastError } from "@/lib/api-client";
import { formatDate, formatDuration, pct } from "@/lib/format";
import type { RunDetail } from "@/lib/repo/runs";
import { ActionTable } from "./action-table";
import { FindingsList } from "./findings-list";
import { JourneyView } from "./journey-view";
import { LivePanel } from "./live-panel";
import { PersonaCompare } from "./persona-compare";
import { RunSummary } from "./run-summary";
import { ScreenshotGrid } from "./screenshot-grid";
import { computeMetrics } from "./run-utils";

const ACTIVE = new Set(["queued", "running", "awaiting_approval", "analyzing"]);
const TABS = ["summary", "users", "journey", "findings", "screenshots", "actions"] as const;

export function RunView({ initial }: { initial: RunDetail }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState(initial);
  const [stopping, setStopping] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const requested = searchParams.get("tab");
  const [tab, setTab] = useState<string>(TABS.includes(requested as (typeof TABS)[number]) ? requested! : "summary");
  const { run } = data;
  const active = ACTIVE.has(run.status);
  const polling = active || run.analysis_status === "running";
  const demo = run.mode === "demo";

  const refresh = useCallback(async () => {
    try {
      setData(await api<RunDetail>(`/api/runs/${run.id}`));
    } catch {
      /* transient polling errors are ignored */
    }
  }, [run.id]);

  useEffect(() => {
    if (!polling) return;
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [polling, refresh]);

  async function stop() {
    setStopping(true);
    try {
      await api(`/api/runs/${run.id}/stop`, { method: "POST" });
      toast.success("Stopping run…");
      await refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setStopping(false);
    }
  }

  async function reanalyze() {
    setReanalyzing(true);
    try {
      await api(`/api/runs/${run.id}/analyze`, { method: "POST" });
      await refresh();
      toast.success("Analysis started");
    } catch (err) {
      toastError(err);
    } finally {
      setReanalyzing(false);
    }
  }

  const metrics = run.metrics ?? computeMetrics(data);
  const severityCounts = (["critical", "high", "medium", "low"] as const).map((s) => ({
    severity: s,
    count: data.findings.filter((f) => f.severity === s).length,
  }));

  return (
    <>
      <PageHeader
        back={{ href: "/runs", label: "Test Runs" }}
        title={data.scenario?.name ?? "Test run"}
        badge={
          <>
            <RunStatusBadge status={run.status} />
            {demo ? (
              <DemoBadge />
            ) : (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
                Live execution
              </span>
            )}
          </>
        }
        description={
          <>
            {data.project?.name} · Started {formatDate(run.started_at ?? run.created_at)}
            {run.model && ` · Planner: ${run.model}`}
          </>
        }
        actions={
          <>
            {active && run.status !== "analyzing" && (
              <Button variant="destructive" onClick={stop} disabled={stopping}>
                {stopping ? <Loader2 className="animate-spin" /> : <Square />} Stop test
              </Button>
            )}
            {!active && !demo && (
              <Button variant="outline" onClick={reanalyze} disabled={reanalyzing || run.analysis_status === "running"}>
                {reanalyzing || run.analysis_status === "running" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Re-run analysis
              </Button>
            )}
            {!active && (
              <Link href={`/reports/${run.id}`} className={buttonVariants({ variant: "outline" })}>
                <FileText /> Report
              </Link>
            )}
          </>
        }
      />

      {demo && (
        <DemoBanner>
          <strong>Demo data — not a real execution.</strong> This run was seeded to illustrate the results dashboard. No
          browser or AI model executed it, so it has no screenshots. Start a live run from the scenario to produce real
          evidence.
        </DemoBanner>
      )}
      {run.error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Run error:</strong> {run.error}
        </div>
      )}

      {active && <LivePanel data={data} onChanged={refresh} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Users tested" value={metrics.personas} icon={Users} />
        <StatCard label="Tasks completed" value={metrics.tasks_completed} icon={CheckCircle2} tone="success" />
        <StatCard label="Tasks failed" value={metrics.tasks_failed} icon={XCircle} tone="danger" />
        <StatCard label="Success rate" value={pct(metrics.success_rate)} icon={Gauge} tone="primary" />
        <StatCard label="Duration" value={formatDuration(metrics.duration_ms)} icon={Clock} tone="neutral" />
        <StatCard
          label="Findings"
          value={data.findings.length}
          hint={
            <span className="flex flex-wrap gap-x-2">
              {severityCounts
                .filter((s) => s.count)
                .map((s) => (
                  <span key={s.severity} className="capitalize">
                    {s.count} {s.severity}
                  </span>
                ))}
              {run.analysis_status === "running" && "Analyzing…"}
            </span>
          }
          tone="warning"
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => {
        setTab(String(v));
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", String(v));
        router.replace(`?${params.toString()}`, { scroll: false });
      }} className="mt-6">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="users">Synthetic Users</TabsTrigger>
            <TabsTrigger value="journey">User Journey</TabsTrigger>
            <TabsTrigger value="findings">Findings ({data.findings.length})</TabsTrigger>
            <TabsTrigger value="screenshots">Screenshots ({data.screenshots.length})</TabsTrigger>
            <TabsTrigger value="actions">Action History ({data.actions.length})</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="summary" className="mt-4">
          <RunSummary data={data} severityCounts={severityCounts} onOpenFindings={() => setTab("findings")} />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <PersonaCompare data={data} />
        </TabsContent>
        <TabsContent value="journey" className="mt-4">
          <JourneyView data={data} />
        </TabsContent>
        <TabsContent value="findings" className="mt-4">
          <FindingsList data={data} />
        </TabsContent>
        <TabsContent value="screenshots" className="mt-4">
          <ScreenshotGrid data={data} />
        </TabsContent>
        <TabsContent value="actions" className="mt-4">
          <ActionTable data={data} />
        </TabsContent>
      </Tabs>
    </>
  );
}
