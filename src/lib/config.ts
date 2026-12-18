import "server-only";

function int(name: string, fallback: number) {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export type AiProviderName = "gemini" | "mock";

/** Server configuration. Read lazily so tests and scripts can set env first. */
export const config = {
  get geminiApiKey() {
    return process.env.GEMINI_API_KEY?.trim() || null;
  },
  get geminiModel() {
    return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  },
  /**
   * Which AI backend runs. "mock" is a deterministic, clearly labelled test
   * double; it is only used when AI_PROVIDER=mock is set explicitly.
   */
  get aiProvider(): AiProviderName | null {
    if (process.env.AI_PROVIDER === "mock") return "mock";
    return this.geminiApiKey ? "gemini" : null;
  },
  /** Lets the browser reach loopback hosts (local test sites). Never enable in shared deployments. */
  get allowLocalTargets() {
    return process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS === "true";
  },
  /**
   * "Record test login" opens a visible browser window on the worker, so it only works where a person
   * can see the worker's screen. Off by default in production; set on both the app and the worker.
   */
  get loginRecording() {
    const flag = process.env.SYNTHETICLAB_LOGIN_RECORDING ?? process.env.WORKER_LOGIN_RECORDING;
    return (flag ?? (process.env.NODE_ENV === "production" ? "false" : "true")) === "true";
  },
  get supabaseUrl() {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  },
  get supabaseAnonKey() {
    return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  },
  get supabaseServiceRoleKey() {
    return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  },
  limits: {
    get maxParticipants() {
      return int("SYNTHETICLAB_MAX_PARTICIPANTS", 8);
    },
    get maxQuestions() {
      return int("SYNTHETICLAB_MAX_QUESTIONS", 12);
    },
    get maxConcurrentRuns() {
      return int("SYNTHETICLAB_MAX_CONCURRENT_RUNS", 3);
    },
    get maxPersonasPerGeneration() {
      return int("SYNTHETICLAB_MAX_PERSONAS_PER_GENERATION", 8);
    },
    get maxPersonasPerProject() {
      return int("SYNTHETICLAB_MAX_PERSONAS_PER_PROJECT", 40);
    },
    get simulationConcurrency() {
      return int("SYNTHETICLAB_SIMULATION_CONCURRENCY", 3);
    },
    get aiCallTimeoutMs() {
      return int("SYNTHETICLAB_AI_TIMEOUT_MS", 60_000);
    },
    /** Attempts per simulation item (1 + retries). */
    get maxAttempts() {
      return int("SYNTHETICLAB_MAX_ATTEMPTS", 3);
    },
    get maxStepsPerTask() {
      return int("SYNTHETICLAB_MAX_STEPS_PER_TASK", 25);
    },
    get browserConcurrency() {
      return int("SYNTHETICLAB_BROWSER_CONCURRENCY", 2);
    },
    get actionTimeoutMs() {
      return int("SYNTHETICLAB_ACTION_TIMEOUT_MS", 8000);
    },
    get navigationTimeoutMs() {
      return int("SYNTHETICLAB_NAVIGATION_TIMEOUT_MS", 15000);
    },
    get approvalTimeoutMs() {
      return int("SYNTHETICLAB_APPROVAL_TIMEOUT_MS", 300_000);
    },
    get browserRunTimeoutMs() {
      return int("SYNTHETICLAB_BROWSER_RUN_TIMEOUT_MS", 30 * 60_000);
    },
    /** A running run whose heartbeat is older than this is resumed on the next poll. */
    get staleRunMs() {
      return int("SYNTHETICLAB_STALE_RUN_MS", 60_000);
    },
  },
};
