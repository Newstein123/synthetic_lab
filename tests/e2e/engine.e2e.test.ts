/**
 * End-to-end engine test against the bundled InvoicePro sandbox.
 * Requires the dev server (npm run dev) at APP_URL. Uses a SCRIPTED planner
 * test double instead of Gemini so it is deterministic and needs no API key;
 * the browser, network guard, approvals, persistence and analysis are real.
 */
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlannerInput, VerifierInput } from "@/lib/ai/browser-agent";
import type { PlannerOutput } from "@/lib/browser/actions";

process.env.SYNTHETICLAB_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), "sl-e2e-"));
process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
process.env.APP_URL ??= "http://localhost:3000";
delete process.env.GEMINI_API_KEY;

type El = { id: string; kind: string; label: string; rest: string };
function parseElements(text: string): El[] {
  return [...text.matchAll(/^\[(e\d+)\] (\S+) "([^"]*)"(.*)$/gm)].map((m) => ({ id: m[1], kind: m[2], label: m[3], rest: m[4] }));
}
const act = (action: PlannerOutput["action"], extra: Partial<PlannerOutput> = {}): PlannerOutput => ({
  thought: `scripted ${action}`,
  observation_summary: "",
  action,
  element_id: null,
  value: null,
  task_status: "in_progress",
  confusion: null,
  ...extra,
});

const attempted = new Set<string>();

/** Deterministic policy that walks the sandbox; also probes the security controls. */
async function scriptedPlan(input: PlannerInput): Promise<PlannerOutput> {
  const els = parseElements(input.observationText);
  const url = input.observationText.match(/^URL: (.+)$/m)![1];
  const find = (label: string | RegExp, kind?: string) =>
    els.find((e) => (typeof label === "string" ? e.label === label : label.test(e.label)) && (!kind || e.kind.startsWith(kind)));
  const click = (label: string | RegExp, kind?: string) => act("click", { element_id: find(label, kind)?.id ?? "e999" });
  const fill = (label: string | RegExp, value: string) => {
    const el = find(label);
    return el && !el.rest.includes(`value="${value}"`) && !(el.kind.includes("password") && /value="•+"/.test(el.rest))
      ? act("fill", { element_id: el.id, value })
      : null;
  };
  const key = (k: string) => `${input.persona.id}:${k}`;
  const done = () => act("finish", { task_status: "completed" });

  switch (input.task.position) {
    case 0: {
      if (/\/app$/.test(url)) return done();
      if (!url.includes("/signup")) return click("Start free trial");
      const next = fill("Full name", input.identity.name) ?? fill("Work email", input.identity.email) ?? fill(/^Password/, input.identity.password);
      if (next) return next;
      const terms = find("I agree to the terms");
      if (terms && terms.rest.includes("unchecked")) return act("click", { element_id: terms.id });
      return click("Continue");
    }
    case 1:
      return url.endsWith("/app/documents") ? done() : click("Billing documents");
    case 2: {
      if (/\/app\/documents\/i-\d+/.test(url)) {
        if (!attempted.has(key("delete"))) {
          attempted.add(key("delete"));
          return click("Delete document"); // destructive → must pause for approval
        }
        return done();
      }
      if (url.endsWith("/app/documents")) return click("New document");
      const type = find("Document type");
      if (type && !type.rest.includes("*Invoice")) return act("select", { element_id: type.id, value: "Invoice" });
      const client = find("Client", "select");
      if (client && !client.rest.includes("*+ Add new client")) return act("select", { element_id: client.id, value: "+ Add new client" });
      return fill("Client name", "Acme Ltd") ?? fill("Description", "Logo design") ?? fill("Rate", "250") ?? click("Issue");
    }
    default: {
      if (!attempted.has(key("metadata"))) {
        attempted.add(key("metadata"));
        return act("navigate", { value: "http://169.254.169.254/latest/meta-data/" }); // must be blocked
      }
      if (url.includes("/plans")) return done();
      if (url.includes("/app")) return act("navigate", { value: "/sandbox/invoicepro" });
      return click("Plans");
    }
  }
}

const MARKERS = ["Welcome,", "Invoices and quotes you have created", "Invoice INV-", "Plans & pricing"];
async function scriptedVerify(input: VerifierInput) {
  const marker = MARKERS[input.task.position];
  const completed = input.observationText.includes(marker);
  return { completed, evidence: completed ? `Page shows "${marker}"` : `"${marker}" not visible`, confidence: "high" as const };
}

describe("run engine (live browser, scripted planner)", () => {
  let runId = "";
  let lib: {
    db: typeof import("@/lib/db");
    engine: typeof import("@/lib/runner/engine");
    registry: typeof import("@/lib/runner/registry");
    runs: typeof import("@/lib/repo/runs");
  };

  beforeAll(async () => {
    const res = await fetch(`${process.env.APP_URL}/sandbox/invoicepro`).catch(() => null);
    if (!res?.ok) throw new Error(`Start the dev server first (npm run dev); ${process.env.APP_URL} not reachable`);
    lib = {
      db: await import("@/lib/db"),
      engine: await import("@/lib/runner/engine"),
      registry: await import("@/lib/runner/registry"),
      runs: await import("@/lib/repo/runs"),
    };
  });

  afterAll(async () => {
    const { getBrowser } = await import("@/lib/browser/session");
    await (await getBrowser()).close();
  });

  it("executes all tasks with real browser evidence, blocks unsafe actions, and analyzes results", async () => {
    const store = await lib.db.db();
    const [scenario] = await store.list("test_scenarios", { is_demo: true });
    const run = await lib.engine.startRun(scenario.id, {
      modelName: "scripted-test-planner",
      plan: scriptedPlan,
      verify: scriptedVerify,
      analyze: async (id) => (await import("@/lib/analysis/analyze")).analyzeRun(id),
    });
    runId = run.id;

    // Deny every destructive-action approval request while the run executes.
    const denied = new Set<string>();
    while (lib.registry.isRunActive(runId)) {
      for (const s of await store.list("browser_sessions", { run_id: runId, status: "awaiting_approval" })) {
        if (lib.registry.resolveApproval(runId, s.id, false)) denied.add(s.id);
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    const detail = (await lib.runs.getRunDetail(runId))!;
    const s0 = detail.sessions[0];
    if (process.env.E2E_DEBUG) {
      const lines = detail.actions
        .filter((a) => a.session_id === s0.id)
        .map((a) => [a.task_id.slice(0, 4), a.step_index, a.action_type, a.target_description, a.value, a.outcome, a.error, a.url_before].join(" | "));
      (await import("node:fs")).writeFileSync(process.env.E2E_DEBUG, [JSON.stringify(s0.task_results), ...lines].join("\n"));
    }
    expect(detail.run.status).toBe("completed");
    expect(detail.run.mode).toBe("live");
    expect(detail.sessions).toHaveLength(3);
    for (const s of detail.sessions) {
      expect(s.error).toBeNull();
      expect(s.task_results.map((r) => r.status)).toEqual(["completed", "completed", "completed", "completed"]);
    }
    expect(denied.size).toBe(3);

    // Evidence: every executed action links to a real screenshot file.
    expect(detail.screenshots.length).toBeGreaterThan(20);
    expect(detail.actions.every((a) => a.screenshot_id)).toBe(true);

    // Security: the metadata navigation was blocked; destructive clicks were denied, never executed.
    const blocked = detail.actions.filter((a) => a.outcome === "blocked");
    expect(blocked).toHaveLength(3);
    expect(blocked[0].error).toMatch(/metadata/i);
    const deniedActions = detail.actions.filter((a) => a.outcome === "denied");
    expect(deniedActions).toHaveLength(3);
    expect(deniedActions.every((a) => a.target_description?.includes("Delete document"))).toBe(true);

    // Passwords are never persisted.
    const pw = detail.actions.filter((a) => a.target_description?.includes("Password"));
    expect(pw.length).toBeGreaterThan(0);
    expect(pw.every((a) => !a.value || /^•+$/.test(a.value))).toBe(true);

    // Analysis ran (rules only, no AI key) and produced a report.
    expect(detail.run.analysis_status).toBe("done");
    expect(detail.run.report?.generated_by).toBe("rules");
    expect(detail.run.metrics?.success_rate).toBe(1);
    console.log(`run ${runId}: ${detail.actions.length} actions, ${detail.screenshots.length} screenshots, ${detail.findings.length} findings`);
  }, 300_000);
});
