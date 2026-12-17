import "server-only";
import { LimitError } from "@/lib/errors";

// Fixed-window limiter kept in process memory. Good enough for a single
// instance; use a shared store (Redis, Upstash) when running several.
const g = globalThis as { __syntheticLabRate?: Map<string, { count: number; reset: number }> };
const buckets = (g.__syntheticLabRate ??= new Map());

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  if (bucket.count >= max) {
    throw new LimitError(`Too many requests. Try again in ${Math.ceil((bucket.reset - now) / 1000)} seconds.`);
  }
  bucket.count++;
}

/** AI generation endpoints: 20 calls per user per minute. */
export function aiRateLimit(userId: string) {
  rateLimit(`ai:${userId}`, 20, 60_000);
}
