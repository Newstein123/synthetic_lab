import "server-only";
import { must } from "@/lib/db/util";
import type { Db } from "@/lib/supabase/server";

export interface Activity {
  id: string;
  kind: "project" | "persona" | "experiment" | "run" | "report" | "decision";
  title: string;
  detail: string;
  href: string;
  at: string;
  isDemo: boolean;
}

export async function getDashboard(db: Db) {
  const head = { count: "exact", head: true } as const;
  const [projects, personas, experiments, completedRuns, reports, activity] = await Promise.all([
    db.from("projects").select("id", head).eq("status", "active"),
    db.from("synthetic_users").select("id", head),
    db.from("research_experiments").select("id", head),
    db.from("simulation_runs").select("id", head).eq("status", "completed"),
    db
      .from("research_reports")
      .select("id, title, generated_by, is_demo, updated_at, projects(name)")
      .order("updated_at", { ascending: false })
      .limit(5),
    recentActivity(db),
  ]);
  for (const r of [projects, personas, experiments, completedRuns]) if (r.error) throw new Error(r.error.message);
  return {
    stats: {
      projects: projects.count ?? 0,
      personas: personas.count ?? 0,
      experiments: experiments.count ?? 0,
      completedRuns: completedRuns.count ?? 0,
    },
    reports: must(reports, "reports"),
    activity,
  };
}

/** Latest changes across the workspace, merged by time. */
async function recentActivity(db: Db): Promise<Activity[]> {
  const [projects, personas, experiments, runs, reports, decisions] = await Promise.all([
    db.from("projects").select("id, name, is_demo, created_at").order("created_at", { ascending: false }).limit(5),
    db.from("synthetic_users").select("id, name, project_id, source, is_demo, updated_at").order("updated_at", { ascending: false }).limit(5),
    db.from("research_experiments").select("id, name, is_demo, created_at").order("created_at", { ascending: false }).limit(5),
    db.from("simulation_runs").select("id, run_number, status, is_demo, updated_at, research_experiments(name)").order("updated_at", { ascending: false }).limit(5),
    db.from("research_reports").select("id, title, is_demo, updated_at").order("updated_at", { ascending: false }).limit(5),
    db.from("decision_actions").select("id, title, status, is_demo, updated_at").order("updated_at", { ascending: false }).limit(5),
  ]);
  const items: Activity[] = [
    ...must(projects).map((p) => ({ id: p.id, kind: "project" as const, title: p.name, detail: "Project created", href: `/projects/${p.id}`, at: p.created_at, isDemo: p.is_demo })),
    ...must(personas).map((p) => ({ id: p.id, kind: "persona" as const, title: p.name, detail: p.source === "ai" ? "Synthetic user generated or edited" : "Synthetic user saved", href: `/synthetic-users?project=${p.project_id}`, at: p.updated_at, isDemo: p.is_demo })),
    ...must(experiments).map((e) => ({ id: e.id, kind: "experiment" as const, title: e.name, detail: "Experiment created", href: `/experiments/${e.id}`, at: e.created_at, isDemo: e.is_demo })),
    ...must(runs).map((r) => ({ id: r.id, kind: "run" as const, title: `${r.research_experiments?.name ?? "Experiment"} · run #${r.run_number}`, detail: `Simulation ${r.status}`, href: `/runs/${r.id}`, at: r.updated_at, isDemo: r.is_demo })),
    ...must(reports).map((r) => ({ id: r.id, kind: "report" as const, title: r.title, detail: "Report generated", href: `/reports/${r.id}`, at: r.updated_at, isDemo: r.is_demo })),
    ...must(decisions).map((d) => ({ id: d.id, kind: "decision" as const, title: d.title, detail: `Decision ${d.status.replace("_", " ")}`, href: "/decisions", at: d.updated_at, isDemo: d.is_demo })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
}
