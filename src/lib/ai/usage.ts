import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "@/lib/config";
import { LimitError } from "@/lib/errors";
import { adminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";

/*
 * Every model call is recorded against the account (and run) whose work caused it. Entry
 * points (run processing, AI API routes) open a scope; generateStructured records into
 * whatever scope is active, so no call site has to pass the owner along.
 */

export interface UsageScope {
  ownerId: string;
  projectId?: string | null;
  runId?: string | null;
}

const scope = new AsyncLocalStorage<UsageScope>();

export function withAiUsage<T>(s: UsageScope, fn: () => Promise<T>): Promise<T> {
  return scope.run(s, fn);
}

/** Records the rest of the current request's model calls against this account (API routes). */
export function enterAiUsage(s: UsageScope) {
  scope.enterWith(s);
}

/** Estimated cost in US dollars from the configured per-million-token prices. */
export function estimateCost(inputTokens: number, outputTokens: number) {
  return (inputTokens * config.pricing.inputPerMillion + outputTokens * config.pricing.outputPerMillion) / 1_000_000;
}

/** Records one model call in the active scope. Never throws: usage must not break research. */
export function recordAiUsage(purpose: string, model: string, inputTokens: number, outputTokens: number) {
  const s = scope.getStore();
  if (!s) return;
  void adminClient()
    .from("ai_usage")
    .insert({
      owner_id: s.ownerId,
      project_id: s.projectId ?? null,
      run_id: s.runId ?? null,
      purpose: purpose.slice(0, 80),
      model: model.slice(0, 80),
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_usd: Number(estimateCost(inputTokens, outputTokens).toFixed(6)),
    })
    .then(({ error }) => {
      if (error) console.warn("[ai-usage] not recorded:", error.message);
    });
}

export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** The signed-in user's AI usage, optionally for one run. */
export async function usageSummary(db: Db, opts: { since?: Date; runId?: string } = {}) {
  const { data } = await db.rpc("ai_usage_summary", { since: opts.since?.toISOString(), for_run: opts.runId });
  const row = data?.[0];
  return {
    calls: Number(row?.calls ?? 0),
    inputTokens: Number(row?.input_tokens ?? 0),
    outputTokens: Number(row?.output_tokens ?? 0),
    costUsd: Number(row?.cost_usd ?? 0),
  };
}

/** Browser task attempts the signed-in user has started this month. */
export async function taskAttemptsThisMonth(db: Db) {
  const { count } = await db
    .from("simulation_responses")
    .select("id, simulation_runs!inner(runner)", { count: "exact", head: true })
    .eq("simulation_runs.runner", "browser")
    .gte("created_at", monthStart().toISOString());
  return count ?? 0;
}

/** Throws when this month's estimated AI spend has reached the account's budget. */
export async function assertWithinAiBudget(db: Db) {
  const budget = config.limits.monthlyAiBudgetUsd;
  if (budget <= 0) return;
  const { costUsd } = await usageSummary(db, { since: monthStart() });
  if (costUsd >= budget) {
    throw new LimitError(`This account has used its AI budget for this month (about $${budget.toFixed(2)}). It resets on the 1st; see Settings → Usage.`);
  }
}

/** Throws when starting `attempts` more browser task attempts would pass this month's limit. */
export async function assertWithinTaskAttempts(db: Db, attempts: number) {
  const limit = config.limits.monthlyTaskAttempts;
  if (limit <= 0) return;
  const used = await taskAttemptsThisMonth(db);
  if (used + attempts > limit) {
    throw new LimitError(
      `This test needs ${attempts} task attempts, but only ${Math.max(0, limit - used)} of this month's ${limit} are left. Use fewer participants or tasks, or wait until the 1st.`,
    );
  }
}
