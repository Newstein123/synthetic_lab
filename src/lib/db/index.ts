import path from "node:path";
import { config } from "@/lib/config";
import { JsonStore } from "./json-store";
import type { DataStore } from "./store";
import { SupabaseStore } from "./supabase-store";

const g = globalThis as unknown as { __slStore?: DataStore; __slSeed?: Promise<void> };

export function getStore(): DataStore {
  if (!g.__slStore) {
    g.__slStore =
      config.supabaseUrl && config.supabaseServiceRoleKey
        ? new SupabaseStore(config.supabaseUrl, config.supabaseServiceRoleKey)
        : new JsonStore(path.join(config.dataDir, "db.json"));
  }
  return g.__slStore;
}

/** Seeds the InvoicePro demo once per process when the database is empty. */
export async function ensureSeeded() {
  if (!g.__slSeed) {
    g.__slSeed = (async () => {
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(getStore());
    })().catch((err) => {
      g.__slSeed = undefined;
      throw err;
    });
  }
  return g.__slSeed;
}

export async function db() {
  await ensureSeeded();
  return getStore();
}

export function newId() {
  return crypto.randomUUID();
}

export function now() {
  return new Date().toISOString();
}
