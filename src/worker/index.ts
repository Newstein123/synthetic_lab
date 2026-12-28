/*
 * Browser worker: runs usability-test simulations in headless Chromium.
 *
 *   npm run worker            (loads .env.local when present)
 *
 * Polls Postgres for queued browser runs (claim_browser_run uses
 * FOR UPDATE SKIP LOCKED, so several workers can run side by side), executes
 * them, and keeps a heartbeat so a crashed worker's run is picked up again.
 * The web app never launches a browser. Health check: GET :WORKER_HEALTH_PORT/health
 * Every minute it records a heartbeat (worker_heartbeats) for the app and for monitoring;
 * every fifth one is also logged as "[worker] alive", which the Cloud Monitoring alert expects.
 */
import { createServer } from "node:http";
import { hostname } from "node:os";
import { checkLogin } from "@/lib/browser/login-check";
import { runLinkCheck } from "@/lib/browser/link-checker";
import { recordLogin } from "@/lib/browser/login-recorder";
import { executeBrowserRun } from "@/lib/browser/runner";
import { getBrowser } from "@/lib/browser/session";
import { config } from "@/lib/config";
import { advanceActiveFlowRuns, advanceFlowRun } from "@/lib/research/flow-runner";
import { adminClient } from "@/lib/supabase/admin";

// Configuration is read lazily, so loading the env file here (after imports) is fine.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* production: env comes from the container */
}

const WORKER_ID = `${hostname()}:${process.pid}`;
const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 2000);
let stopping = false;
let busy = false;
const STARTED_AT = new Date().toISOString();
const VERSION = process.env.K_REVISION ?? process.env.WORKER_VERSION ?? "local";
let beats = 0;

async function heartbeat() {
  const now = new Date();
  const { error } = await adminClient()
    .from("worker_heartbeats")
    .upsert({ worker_id: WORKER_ID, version: VERSION, started_at: STARTED_AT, last_seen_at: now.toISOString(), busy, login_recording: RECORD_LOGINS });
  if (error) console.error("[worker] heartbeat failed:", error.message);
  // Forget workers that have been gone for a week.
  await adminClient().from("worker_heartbeats").delete().lt("last_seen_at", new Date(now.getTime() - 7 * 86_400_000).toISOString());
  if (beats++ % 5 === 0) console.log(`[worker] alive ${WORKER_ID} busy=${busy}`);
}

async function claim() {
  const { data, error } = await adminClient().rpc("claim_browser_run", { worker_id: WORKER_ID });
  if (error) throw new Error(`claim failed: ${error.message}`);
  return data?.[0] ?? null;
}

// Login recording runs a hidden browser that the user sees and controls inside the app.
const RECORD_LOGINS = config.loginRecording;

async function claimRecording() {
  if (!RECORD_LOGINS) return null;
  const { data, error } = await adminClient().rpc("claim_login_recording", { worker_id: WORKER_ID });
  if (error) throw new Error(`recording claim failed: ${error.message}`);
  return data?.[0] ?? null;
}

// "Check login" requests: quick (two page loads), so they go before queued runs.
async function claimCheck() {
  const { data, error } = await adminClient().rpc("claim_login_check", { worker_id: WORKER_ID });
  if (error) throw new Error(`login check claim failed: ${error.message}`);
  return data?.[0] ?? null;
}

// Link checks crawl the project's site (no AI); claimed after login checks, before test runs.
async function claimLinkCheck() {
  const { data, error } = await adminClient().rpc("claim_link_check", { worker_id: WORKER_ID });
  if (error) throw new Error(`link check claim failed: ${error.message}`);
  return data?.[0] ?? null;
}

// Flows move to their next step when a step's run finishes (below); this sweep catches the rest,
// e.g. a step cancelled from the app or a flow whose previous worker stopped mid-way.
const FLOW_SWEEP_MS = 5000;
let lastFlowSweep = 0;

async function loop() {
  console.log(`[worker] ${WORKER_ID} started; polling every ${POLL_MS}ms; login recording ${RECORD_LOGINS ? "on" : "off"}`);
  while (!stopping) {
    try {
      const recording = await claimRecording();
      if (recording) {
        busy = true;
        console.log(`[worker] opening login browser for project ${recording.project_id}`);
        // WORKER_RECORDING_HEADLESS=false also shows the window on the worker's own screen (local debugging).
        await recordLogin(recording, { headless: process.env.WORKER_RECORDING_HEADLESS !== "false" }).finally(() => {
          busy = false;
        });
        continue;
      }
      const check = await claimCheck();
      if (check) {
        busy = true;
        console.log(`[worker] checking the saved login for project ${check.project_id}`);
        await checkLogin(check).finally(() => {
          busy = false;
        });
        continue;
      }
      const linkCheck = await claimLinkCheck();
      if (linkCheck) {
        busy = true;
        console.log(`[worker] link check ${linkCheck.id} for project ${linkCheck.project_id}`);
        await runLinkCheck(linkCheck, WORKER_ID)
          .catch(async (err) => {
            console.error(`[worker] link check ${linkCheck.id} failed:`, err instanceof Error ? err.message : err);
            await adminClient()
              .from("link_checks")
              .update({ status: "failed", error: "The browser worker failed during the link check.", finished_at: new Date().toISOString() })
              .eq("id", linkCheck.id)
              .eq("status", "running");
          })
          .finally(() => {
            busy = false;
          });
        continue;
      }
      if (Date.now() - lastFlowSweep > FLOW_SWEEP_MS) {
        lastFlowSweep = Date.now();
        await advanceActiveFlowRuns();
      }
      const run = await claim();
      if (!run) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        continue;
      }
      busy = true;
      console.log(`[worker] run ${run.id} claimed (${run.status})`);
      try {
        await executeBrowserRun(run, WORKER_ID);
        console.log(`[worker] run ${run.id} finished`);
      } catch (err) {
        console.error(`[worker] run ${run.id} failed:`, err instanceof Error ? err.message : err);
        await adminClient()
          .from("simulation_runs")
          .update({ status: "failed", error: "The browser worker failed while running this test.", finished_at: new Date().toISOString() })
          .eq("id", run.id)
          .not("status", "in", "(completed,cancelled)");
      } finally {
        busy = false;
      }
      if (run.flow_run_id) await advanceFlowRun(run.flow_run_id);
    } catch (err) {
      console.error("[worker]", err instanceof Error ? err.message : err);
      await new Promise((r) => setTimeout(r, POLL_MS * 2));
    }
  }
}

const port = Number(process.env.WORKER_HEALTH_PORT ?? 0);
if (port) {
  createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, worker: WORKER_ID, busy }));
      return;
    }
    res.writeHead(404).end();
  }).listen(port, () => console.log(`[worker] health on :${port}/health`));
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log("[worker] shutting down (current run resumes on another worker if interrupted)");
  try {
    await (await getBrowser()).close();
  } catch {
    /* browser may not have started */
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

void heartbeat();
setInterval(() => void heartbeat().catch(() => {}), 60_000);
void loop();
