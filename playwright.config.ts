import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against their own dev server on port 3100 using the
 * deterministic mock AI provider (never real Gemini), the local Supabase stack
 * and MailHog (`npm run db:start`), plus a fixture website and a browser worker
 * for usability tests. A normal dev server on :3000 can keep running.
 */
const PORT = 3100;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: `AI_PROVIDER=mock SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true SYNTHETICLAB_RESEARCH_TYPES=true NEXT_DIST_DIR=.next-e2e npx next dev -p ${PORT}`,
      url: `http://localhost:${PORT}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    // Website used as the usability-test target.
    { command: "node tests/fixtures/serve.mjs", url: "http://localhost:4173/", reuseExistingServer: false },
    // Browser worker with the mock planner; loopback is allowed only for this local test site.
    {
      command:
        "AI_PROVIDER=mock SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true WORKER_HEALTH_PORT=4174 WORKER_POLL_MS=500 WORKER_LOGIN_RECORDING=true WORKER_RECORDING_HEADLESS=true npm run worker",
      url: "http://localhost:4174/health",
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
