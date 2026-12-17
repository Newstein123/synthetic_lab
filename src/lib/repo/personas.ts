import "server-only";
import type { Session } from "@/lib/auth";
import { config } from "@/lib/config";
import type { PersonaSnapshotRow, SyntheticUserRow } from "@/lib/db/types";
import { must } from "@/lib/db/util";
import { profileChanged, toProfile, type PersonaProfile } from "@/lib/domain";
import { LimitError } from "@/lib/errors";
import type { Db } from "@/lib/supabase/server";

export async function listPersonas(db: Db, opts: { projectId?: string } = {}) {
  let q = db.from("synthetic_users").select("*").order("created_at", { ascending: true });
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  return must(await q, "personas");
}

export async function getPersona(db: Db, id: string) {
  return must(await db.from("synthetic_users").select("*").eq("id", id).single(), "persona");
}

export async function createPersonas(
  { db }: Session,
  projectId: string,
  profiles: PersonaProfile[],
  source: "ai" | "manual" | "demo",
  isDemo = false,
) {
  const { count } = await db.from("synthetic_users").select("id", { count: "exact", head: true }).eq("project_id", projectId);
  const max = config.limits.maxPersonasPerProject;
  if ((count ?? 0) + profiles.length > max) throw new LimitError(`A project can have at most ${max} synthetic users`);
  return must(
    await db
      .from("synthetic_users")
      .insert(profiles.map((p) => ({ ...p, project_id: projectId, source, is_demo: isDemo })))
      .select(),
    "persona",
  );
}

/**
 * Saves a profile. Any change to the profile creates a new version, so earlier
 * simulations stay tied to the snapshot they actually used.
 */
export async function updatePersona({ db }: Session, id: string, profile: PersonaProfile) {
  const current = await getPersona(db, id);
  if (!profileChanged(toProfile(current), profile)) return current;
  return must(
    await db
      .from("synthetic_users")
      .update({ ...profile, version: current.version + 1 })
      .eq("id", id)
      .eq("version", current.version) // optimistic concurrency
      .select()
      .single(),
    "persona",
  );
}

export async function deletePersona({ db }: Session, id: string) {
  must(await db.from("synthetic_users").delete().eq("id", id).select("id").single(), "persona");
}

export async function listSnapshots(db: Db, personaId: string) {
  return must(
    await db.from("persona_snapshots").select("*").eq("synthetic_user_id", personaId).order("version", { ascending: false }),
    "snapshots",
  );
}

/** Returns the frozen snapshot of the persona's current version, creating it on first use. */
export async function ensureSnapshot(db: Db, persona: SyntheticUserRow): Promise<PersonaSnapshotRow> {
  const existing = await db
    .from("persona_snapshots")
    .select("*")
    .eq("synthetic_user_id", persona.id)
    .eq("version", persona.version)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data;
  const inserted = await db
    .from("persona_snapshots")
    .insert({ synthetic_user_id: persona.id, version: persona.version, profile: toProfile(persona) })
    .select()
    .single();
  if (inserted.error?.code === "23505") return ensureSnapshot(db, persona); // created concurrently
  return must(inserted, "snapshot");
}
