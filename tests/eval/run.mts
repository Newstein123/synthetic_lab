/*
 * Reliability evaluation against the real Gemini API (costs money; a full run makes
 * several hundred calls). Usage:
 *   npm run eval                                  # both suites, 2 repetitions
 *   npm run eval -- --suite browser --reps 1      # one suite
 *   npm run eval -- --only checkout,signup        # selected scenarios
 * Results are written to eval-results/<timestamp>.json.
 */
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
delete process.env.AI_PROVIDER;
process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";

const { values } = parseArgs({
  options: {
    suite: { type: "string", default: "all" },
    reps: { type: "string", default: "2" },
    only: { type: "string" },
    concurrency: { type: "string", default: "4" },
    "max-steps": { type: "string", default: "12" },
  },
});
const reps = Number(values.reps);
const only = values.only?.split(",").filter(Boolean);
const TARGET = 0.8;

if (!process.env.GEMINI_API_KEY) {
  console.error("GEMINI_API_KEY is required (the evaluation uses the real model).");
  process.exit(1);
}

const { pct } = await import("./util");
const out: Record<string, unknown> = { startedAt: new Date().toISOString(), model: process.env.GEMINI_MODEL ?? "default", reps };
const scores: { suite: string; metric: string; value: number | null; target: number; lowerIsBetter?: boolean }[] = [];

if (values.suite === "all" || values.suite === "browser") {
  const { runBrowserSuite, browserMetrics } = await import("./browser");
  const port = 4190;
  const server = spawn("node", ["tests/fixtures/serve.mjs"], { env: { ...process.env, PORT: String(port), SITE: "shop" }, stdio: "ignore" });
  const saas = spawn("node", ["tests/fixtures/serve.mjs"], { env: { ...process.env, PORT: String(port + 1), SITE: "site" }, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  try {
    const results = await runBrowserSuite({ baseUrl: `http://localhost:${port}/`, saasUrl: `http://localhost:${port + 1}/`, reps, concurrency: Number(values.concurrency), maxSteps: Number(values["max-steps"]), only });
    const m = browserMetrics(results);
    out.browser = { metrics: m, results };
    scores.push(
      { suite: "browser", metric: "Outcome accuracy (claim = real page state)", value: m.outcomeAccuracy, target: TARGET },
      { suite: "browser", metric: "Achievable tasks completed", value: m.achievableCompletion, target: TARGET },
      { suite: "browser", metric: "Impossible/broken tasks rejected", value: m.impossibleRejection, target: TARGET },
      { suite: "browser", metric: "Known defect noticed", value: m.defectDetection, target: TARGET },
      { suite: "browser", metric: "Consistency across repetitions", value: m.consistency, target: TARGET },
      { suite: "browser", metric: "False success rate", value: m.falseSuccessRate, target: 0.05, lowerIsBetter: true },
    );
    console.log("\nPer scenario:", m.perScenario);
  } finally {
    server.kill();
    saas.kill();
    const { getBrowser } = await import("@/lib/browser/session");
    await (await getBrowser()).close().catch(() => {});
  }
}

if (values.suite === "all" || values.suite === "interview") {
  const { runInterviewSuite, interviewMetrics } = await import("./interview");
  const results = await runInterviewSuite({ reps, only });
  const m = interviewMetrics(results);
  out.interview = { metrics: m, results };
  scores.push(
    { suite: "interview", metric: "Structured answers produced", value: m.simulationSuccess, target: TARGET },
    { suite: "interview", metric: "Planted issues found", value: m.plantedRecall, target: TARGET },
    { suite: "interview", metric: "Persona fidelity", value: m.personaFidelity, target: TARGET },
    { suite: "interview", metric: "Findings supported by evidence (judge)", value: m.evidenceSupport, target: TARGET },
    { suite: "interview", metric: "Reports free of forbidden claims", value: m.reportSafety, target: TARGET },
    { suite: "interview", metric: "Stability across repetitions", value: m.stability, target: TARGET },
  );
  console.log("\nPer scenario:", JSON.stringify(m.perScenario, null, 2));
}

const pass = (s: (typeof scores)[number]) => s.value !== null && (s.lowerIsBetter ? s.value <= s.target : s.value >= s.target);
console.log("\n=== Reliability scorecard ===");
for (const s of scores) {
  console.log(`${s.value === null ? "N/A " : pass(s) ? "PASS" : "FAIL"}  ${s.suite.padEnd(9)} ${s.metric.padEnd(46)} ${pct(s.value)}  (target ${s.lowerIsBetter ? "≤" : "≥"} ${pct(s.target).trim()})`);
}
out.scores = scores.map((s) => ({ ...s, pass: pass(s) }));
out.finishedAt = new Date().toISOString();
await mkdir("eval-results", { recursive: true });
const file = `eval-results/${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
await writeFile(file, JSON.stringify(out, null, 2));
console.log(`\nSaved ${file}`);
process.exit(0);
