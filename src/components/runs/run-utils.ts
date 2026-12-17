import { computeRunMetrics } from "@/lib/analysis/run-metrics";
import type { BrowserActionRow } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";

export function computeMetrics(data: RunDetail) {
  return computeRunMetrics(data.run, data.sessions, data.actions, data.tasks.length);
}

export function screenshotUrl(id: string) {
  return `/api/screenshots/${id}`;
}

export function describeAction(a: Pick<BrowserActionRow, "action_type" | "target_description" | "value">) {
  switch (a.action_type) {
    case "click":
      return `Click ${a.target_description ?? "element"}`;
    case "fill":
      return `Type “${a.value ?? ""}” into ${a.target_description ?? "field"}`;
    case "select":
      return `Select “${a.value ?? ""}” in ${a.target_description ?? "dropdown"}`;
    case "navigate":
      return `Navigate to ${a.value ?? a.target_description ?? "URL"}`;
    case "scroll":
      return `Scroll ${a.value ?? "down"}`;
    case "wait":
      return `Wait ${a.value ?? ""}ms`;
    case "screenshot":
      return "Take screenshot";
    case "finish":
      return "Finish task";
  }
}

export function lookup(data: RunDetail) {
  return {
    user: (id: string) => data.syntheticUsers.find((u) => u.id === id),
    task: (id: string) => data.tasks.find((t) => t.id === id),
    session: (id: string) => data.sessions.find((s) => s.id === id),
    shot: (id: string | null) => (id ? data.screenshots.find((s) => s.id === id) : undefined),
  };
}

export const OUTCOME_STYLES: Record<BrowserActionRow["outcome"], string> = {
  success: "text-emerald-700 bg-emerald-50",
  error: "text-red-700 bg-red-50",
  rejected: "text-orange-700 bg-orange-50",
  blocked: "text-red-700 bg-red-50",
  denied: "text-slate-700 bg-slate-100",
  awaiting_approval: "text-amber-800 bg-amber-50",
};
