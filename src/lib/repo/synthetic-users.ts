import { AVATAR_COLORS } from "@/lib/constants";
import { db, newId, now } from "@/lib/db";
import type { SyntheticUserRow } from "@/lib/db/types";
import type { z } from "zod";
import type { SyntheticUserInput, syntheticUserUpdate } from "@/lib/validation";


export async function listSyntheticUsers(filter: { projectId?: string } = {}) {
  const store = await db();
  const rows = await store.list("synthetic_users", undefined, {
    orderBy: "created_at",
    ascending: false,
  });
  return filter.projectId ? rows.filter((r) => r.project_id === filter.projectId) : rows;
}

export async function getSyntheticUser(id: string) {
  const store = await db();
  return store.get("synthetic_users", id);
}

export async function createSyntheticUsers(inputs: SyntheticUserInput[]) {
  const store = await db();
  const ts = now();
  const rows: SyntheticUserRow[] = inputs.map((input, i) => ({
    id: newId(),
    ...input,
    avatar_color: input.avatar_color ?? AVATAR_COLORS[i % AVATAR_COLORS.length],
    is_demo: false,
    created_at: ts,
    updated_at: ts,
  }));
  return store.insert("synthetic_users", rows);
}

export async function updateSyntheticUser(id: string, patch: z.infer<typeof syntheticUserUpdate>) {
  const store = await db();
  return store.update("synthetic_users", id, { ...patch, updated_at: now() });
}

export async function duplicateSyntheticUser(id: string) {
  const store = await db();
  const original = await store.get("synthetic_users", id);
  if (!original) return null;
  const ts = now();
  const copy: SyntheticUserRow = {
    ...original,
    id: newId(),
    name: `${original.name} (copy)`,
    source: "duplicated",
    is_demo: false,
    created_at: ts,
    updated_at: ts,
  };
  const [row] = await store.insert("synthetic_users", [copy]);
  return row;
}

export async function deleteSyntheticUser(id: string) {
  const store = await db();
  await store.remove("scenario_synthetic_users", { synthetic_user_id: id });
  return (await store.remove("synthetic_users", { id })) > 0;
}
