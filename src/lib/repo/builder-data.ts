import type { ResearchLanguage } from "@/lib/domain";
import "server-only";
import type { BuilderProject } from "@/components/experiments/experiment-builder";
import { must } from "@/lib/db/util";
import type { Db } from "@/lib/supabase/server";
import { isUsable } from "./test-sessions";

/** Active projects with their personas, for the experiment builder's project and participant pickers. */
export async function builderProjects(db: Db): Promise<BuilderProject[]> {
  const [projects, personas, sessions] = await Promise.all([
    db.from("projects").select("id, name, research_language, test_url, test_authorized_at").eq("status", "active").order("created_at", { ascending: false }),
    db.from("synthetic_users").select("id, name, occupation, version, project_id").order("created_at"),
    db.from("test_sessions").select("id, label, project_id, status, expires_at").order("created_at"),
  ]);
  const logins = sessions.data ?? [];
  const all = must(personas, "personas");
  return must(projects, "projects").map((p) => ({
    id: p.id,
    name: p.name,
    research_language: p.research_language as ResearchLanguage,
    test_url: p.test_authorized_at ? p.test_url : null,
    logins: logins.filter((l) => l.project_id === p.id).map((l) => ({ id: l.id, label: l.label, usable: isUsable(l) })),
    personas: all.filter((u) => u.project_id === p.id),
  }));
}
