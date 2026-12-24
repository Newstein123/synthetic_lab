import "server-only";
import { z } from "zod";
import { plannerOutput, type PlannerOutput } from "@/lib/browser/actions";
import { describeElement, type Observation } from "@/lib/browser/observe";
import { contentWords, coverage } from "@/lib/research/text";
import { generateStructured } from "./gemini-client";
import { browserPlannerPrompt, browserVerifierPrompt, type PlannerInput, type VerifierInput } from "./prompts/browser.v1";

export type { PlannerInput, VerifierInput };

export const verifierOutput = z.object({
  completed: z.boolean(),
  evidence: z.string().max(500).describe("Exact visible text/URL supporting the verdict"),
  confidence: z.enum(["low", "medium", "high"]),
  unsupported_claims: z
    .array(z.string().max(300))
    .max(5)
    .default([])
    .describe("Statements in the claim that neither the current page nor the earlier notes show"),
});
export type VerifierOutput = z.infer<typeof verifierOutput>;

const jpeg = (b: Buffer) => [{ mimeType: "image/jpeg", data: b.toString("base64") }];

/** Persona + task + current page (elements and screenshot) → one structured action. */
export function planNextAction(input: PlannerInput, screenshot: Buffer, signal?: AbortSignal) {
  return generateStructured({
    prompt: browserPlannerPrompt,
    input,
    language: input.language,
    schema: plannerOutput,
    temperature: 0.3,
    timeoutMs: 45_000,
    signal,
    images: jpeg(screenshot),
    mock: mockPlan,
  });
}

/** Independently checks a "task completed" claim against the current page. */
export function verifyTaskCompletion(input: VerifierInput, screenshot: Buffer, signal?: AbortSignal) {
  return generateStructured({
    prompt: browserVerifierPrompt,
    input,
    schema: verifierOutput,
    temperature: 0,
    timeoutMs: 45_000,
    signal,
    images: jpeg(screenshot),
    mock: ({ task, observation }) => {
      const met = criteriaMet(task.success_criteria, observation);
      return {
        completed: met,
        evidence: `[Mock verifier] ${met ? "Page text matches" : "Page text does not match"} the completion condition (${observation.url})`,
        confidence: "medium" as const,
        unsupported_claims: [],
      };
    },
  });
}

// ── Deterministic mock planner (AI_PROVIDER=mock only) ─────────────────
// A simple keyword-following "user": it fills empty fields with the test
// identity and clicks the element whose label best matches the task.

const SYNONYMS: Record<string, string[]> = {
  cost: ["pricing", "price", "prices", "plans", "plan"],
  costs: ["pricing", "price", "prices", "plans", "plan"],
  pricing: ["price", "prices", "plans", "plan"],
  account: ["sign", "signup", "register", "create", "join"],
  create: ["sign", "signup", "register", "join"],
  delete: ["remove", "settings", "account"],
};

function pageText(obs: Observation) {
  return [obs.title, ...obs.headings, ...obs.alerts, obs.text].join(" ");
}

function criteriaMet(criteria: string, obs: Observation) {
  return coverage(criteria, pageText(obs)) >= 0.5;
}

function mockPlan(input: PlannerInput): PlannerOutput {
  const { observation: obs, task, identity, history, step, maxSteps } = input;
  const base = { observation_summary: `[Mock planner] ${obs.title}`, confusion: null };
  if (criteriaMet(task.success_criteria, obs)) {
    return { ...base, thought: "[Mock planner] The page shows what the task asked for.", action: "finish", element_id: null, value: null, task_status: "completed" };
  }
  const tried = (label: string) => history.some((h) => h.includes(label));
  const empty = obs.elements.find(
    (e) => e.tag === "input" && ["text", "email", "password"].includes(e.type ?? "text") && !e.value && !e.disabled,
  );
  if (empty) {
    const kind = `${empty.type} ${empty.label}`.toLowerCase();
    const value = kind.includes("password") ? identity.password : kind.includes("email") ? identity.email : identity.name;
    return { ...base, thought: `[Mock planner] Filling in ${empty.label}.`, action: "fill", element_id: empty.id, value, task_status: "in_progress" };
  }
  const direct = contentWords(task.text);
  const related = new Set([...direct].flatMap((w) => SYNONYMS[w] ?? []));
  const scored = obs.elements
    .filter((e) => (e.role === "link" || e.role === "button") && !e.disabled && !tried(describeElement(e)))
    // Words from the task count double; synonyms count once.
    .map((e) => ({ e, score: [...contentWords(e.label)].reduce((n, w) => n + (direct.has(w) ? 2 : related.has(w) ? 1 : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (scored.length && step < maxSteps) {
    const el = scored[0].e;
    return { ...base, thought: `[Mock planner] "${el.label}" looks related to the task.`, action: "click", element_id: el.id, value: null, task_status: "in_progress" };
  }
  return {
    ...base,
    thought: "[Mock planner] I cannot find anything related to the task, so I give up.",
    action: "finish",
    element_id: null,
    value: null,
    task_status: "failed",
    confusion: "[Mock planner] No link or button matched the task.",
  };
}
