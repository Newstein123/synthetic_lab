import path from "node:path";

function int(name: string, fallback: number) {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/**
 * Server-side configuration. Secrets are read from non-NEXT_PUBLIC env vars,
 * so Next.js never inlines them into client bundles.
 */
export const config = {
  get dataDir() {
    return process.env.SYNTHETICLAB_DATA_DIR ?? path.join(process.cwd(), ".data");
  },
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get geminiApiKey() {
    return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null;
  },
  get geminiModel() {
    return process.env.GEMINI_MODEL || "gemini-2.5-flash";
  },
  get supabaseUrl() {
    return process.env.SUPABASE_URL || null;
  },
  get supabaseServiceRoleKey() {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || null;
  },
  /** Permits loopback targets (localhost) for the bundled sandbox. Never link-local/metadata. */
  get allowLocalTargets() {
    return process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS === "true";
  },
  limits: {
    get maxStepsPerTask() {
      return int("SYNTHETICLAB_MAX_STEPS_PER_TASK", 15);
    },
    get maxSyntheticUsersPerRun() {
      return int("SYNTHETICLAB_MAX_USERS_PER_RUN", 5);
    },
    get maxTasksPerScenario() {
      return 10;
    },
    get actionTimeoutMs() {
      return int("SYNTHETICLAB_ACTION_TIMEOUT_MS", 8_000);
    },
    get navigationTimeoutMs() {
      return int("SYNTHETICLAB_NAVIGATION_TIMEOUT_MS", 15_000);
    },
    get runTimeoutMs() {
      return int("SYNTHETICLAB_RUN_TIMEOUT_MS", 20 * 60_000);
    },
    get approvalTimeoutMs() {
      return int("SYNTHETICLAB_APPROVAL_TIMEOUT_MS", 5 * 60_000);
    },
    get sessionConcurrency() {
      return int("SYNTHETICLAB_SESSION_CONCURRENCY", 2);
    },
  },
};
