/**
 * In-process registry of executing runs: abort signals for "Stop test" and
 * pending human approvals for potentially destructive actions.
 * For multi-instance deployments this moves to Redis (BullMQ job + pub/sub).
 */
interface ActiveRun {
  abort: AbortController;
  approvals: Map<string, (approved: boolean) => void>;
}

const g = globalThis as unknown as { __slRuns?: Map<string, ActiveRun> };
const runs: Map<string, ActiveRun> = (g.__slRuns ??= new Map());

export function registerRun(runId: string) {
  const entry: ActiveRun = { abort: new AbortController(), approvals: new Map() };
  runs.set(runId, entry);
  return entry.abort.signal;
}

export function unregisterRun(runId: string) {
  const entry = runs.get(runId);
  entry?.approvals.forEach((resolve) => resolve(false));
  runs.delete(runId);
}

export function isRunActive(runId: string) {
  return runs.has(runId);
}

export function stopRun(runId: string) {
  const entry = runs.get(runId);
  if (!entry) return false;
  entry.abort.abort(new Error("Stopped by user"));
  entry.approvals.forEach((resolve) => resolve(false));
  return true;
}

export function resolveApproval(runId: string, sessionId: string, approved: boolean) {
  const resolve = runs.get(runId)?.approvals.get(sessionId);
  if (!resolve) return false;
  resolve(approved);
  return true;
}

/** Resolves true if a human approves, false on denial, timeout or stop. */
export function waitForApproval(runId: string, sessionId: string, timeoutMs: number) {
  const entry = runs.get(runId);
  if (!entry) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const finish = (approved: boolean) => {
      clearTimeout(timer);
      entry.approvals.delete(sessionId);
      resolve(approved);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    entry.approvals.set(sessionId, finish);
  });
}
