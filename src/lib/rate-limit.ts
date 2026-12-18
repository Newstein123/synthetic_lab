import "server-only";
import { LimitError } from "@/lib/errors";
import type { Db } from "@/lib/supabase/server";

/**
 * Fixed-window limiter for the signed-in user, counted in Postgres (hit_rate_limit) so it holds
 * across every app instance.
 */
export async function rateLimit(db: Db, bucket: string, max: number, windowMs: number) {
  const { data, error } = await db.rpc("hit_rate_limit", { bucket, max_hits: max, window_seconds: Math.ceil(windowMs / 1000) });
  if (error) throw new Error(`Rate limit check failed: ${error.message}`);
  const result = data?.[0];
  if (result && !result.allowed) {
    throw new LimitError(`Too many requests. Try again in ${result.retry_after_seconds} seconds.`);
  }
}

/** AI generation endpoints: 20 calls per user per minute. */
export function aiRateLimit(db: Db) {
  return rateLimit(db, "ai", 20, 60_000);
}
