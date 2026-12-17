import "server-only";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { config } from "@/lib/config";
import type { Database } from "@/lib/db/database.types";

let admin: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Service-role client that bypasses RLS. Used only by the background run
 * worker, which always scopes its queries by the run's owner_id.
 */
export function adminClient() {
  if (!config.supabaseServiceRoleKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  admin ??= createClient<Database>(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Node 20 has no global WebSocket (needed by the unused realtime client) outside Next.js.
    ...(typeof globalThis.WebSocket === "undefined" ? { realtime: { transport: WebSocket as never } } : {}),
  });
  return admin;
}
