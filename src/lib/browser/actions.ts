import "server-only";
import type { Page } from "playwright";
import { z } from "zod";
import { config } from "@/lib/config";
import { checkUrl } from "@/lib/security/url-guard";
import { describeElement, type ElementInfo, type Observation } from "./observe";

/**
 * What the planner may return. Flat on purpose (Gemini structured output
 * handles flat objects best); turned into a discriminated action by validateAction.
 */
export type ActionType = "navigate" | "click" | "fill" | "select" | "scroll" | "wait" | "screenshot" | "finish";

export const plannerOutput = z.object({
  thought: z.string().max(600).describe("Your reasoning as this persona, first person, 1-3 sentences"),
  observation_summary: z.string().max(400).describe("What the current page shows that matters for the task"),
  action: z.enum(["navigate", "click", "fill", "select", "scroll", "wait", "screenshot", "finish"]),
  element_id: z.string().nullable().describe("Element handle like 'e12' for click/fill/select; otherwise null"),
  value: z
    .string()
    .nullable()
    .describe("fill: text to type; select: option text; navigate: URL; scroll: 'up' or 'down'; wait: milliseconds; otherwise null"),
  task_status: z
    .enum(["in_progress", "completed", "failed"])
    .describe("'completed' or 'failed' only together with action 'finish'"),
  confusion: z
    .string()
    .nullable()
    .describe("If something on the page is confusing or frustrating for this persona, describe it briefly; else null"),
});
export type PlannerOutput = z.infer<typeof plannerOutput>;

export type ValidatedAction =
  | { type: "navigate"; url: string }
  | { type: "click"; element: ElementInfo }
  | { type: "fill"; element: ElementInfo; text: string }
  | { type: "select"; element: ElementInfo; optionValue: string; optionText: string }
  | { type: "scroll"; direction: "up" | "down" }
  | { type: "wait"; ms: number }
  | { type: "screenshot" }
  | { type: "finish"; status: "completed" | "failed"; reason: string };

export type ValidationResult = { ok: true; action: ValidatedAction } | { ok: false; error: string; blocked?: boolean };

const FILLABLE_INPUTS = new Set(["text", "email", "password", "search", "tel", "url", "number", "date", "time", "datetime-local", "month", "week"]);
const PAYMENT_AUTOCOMPLETE = /^cc-|card/i;
const PAYMENT_LABEL = /card number|credit card|cvv|cvc|expiry|iban|routing number|account number/i;

const DESTRUCTIVE =
  /\b(delete|remove|destroy|erase|deactivate|close (my )?account|cancel (my )?(subscription|plan|account|membership)|unsubscribe|pay( now)?|purchase|buy( now)?|checkout|place order|confirm payment|subscribe now|upgrade now|transfer|send money|wipe|reset all|revoke)\b/i;

export function isDestructive(action: ValidatedAction): string | null {
  if (action.type !== "click") return null;
  const label = action.element.label;
  return DESTRUCTIVE.test(label) ? `Click ${describeElement(action.element)} — this looks like a destructive or financial action.` : null;
}

export async function validateAction(
  plan: PlannerOutput,
  obs: Observation,
  allowedDomains: string[],
): Promise<ValidationResult> {
  const elementId = plan.element_id?.trim().replace(/^\[|\]$/g, "");
  const element = elementId ? obs.elements.find((e) => e.id === elementId) : undefined;
  const needElement = (kind: string) =>
    ({ ok: false, error: `${kind} requires a valid element_id from the current page (got ${JSON.stringify(plan.element_id)})` }) as const;

  switch (plan.action) {
    case "navigate": {
      if (!plan.value) return { ok: false, error: "navigate requires a URL in value" };
      let url: string;
      try {
        url = new URL(plan.value, obs.url).toString();
      } catch {
        return { ok: false, error: `Invalid URL ${plan.value}` };
      }
      const verdict = await checkUrl(url, { allowedDomains });
      if (!verdict.ok) return { ok: false, error: `Navigation blocked by policy: ${verdict.reason}`, blocked: true };
      return { ok: true, action: { type: "navigate", url } };
    }
    case "click": {
      if (!element) return needElement("click");
      if (element.disabled) return { ok: false, error: `${describeElement(element)} is disabled` };
      if (element.type === "file") return { ok: false, error: "File uploads are disabled", blocked: true };
      return { ok: true, action: { type: "click", element } };
    }
    case "fill": {
      if (!element) return needElement("fill");
      const fillable =
        element.tag === "textarea" ||
        element.role === "textbox" ||
        (element.tag === "input" && FILLABLE_INPUTS.has(element.type ?? "text"));
      if (!fillable) return { ok: false, error: `${describeElement(element)} is not a text field` };
      if (PAYMENT_AUTOCOMPLETE.test(element.autocomplete ?? "") || PAYMENT_LABEL.test(element.label)) {
        return { ok: false, error: "Entering payment details is not allowed", blocked: true };
      }
      const text = plan.value ?? "";
      if (text.length > 500) return { ok: false, error: "Text is too long (max 500 characters)" };
      return { ok: true, action: { type: "fill", element, text } };
    }
    case "select": {
      if (!element) return needElement("select");
      if (element.tag !== "select" || !element.options) return { ok: false, error: `${describeElement(element)} is not a dropdown` };
      const wanted = (plan.value ?? "").trim().toLowerCase();
      const option = element.options.find((o) => o.text.toLowerCase() === wanted || o.value.toLowerCase() === wanted);
      if (!option) return { ok: false, error: `Option "${plan.value}" not found in ${describeElement(element)}` };
      return { ok: true, action: { type: "select", element, optionValue: option.value, optionText: option.text } };
    }
    case "scroll":
      return { ok: true, action: { type: "scroll", direction: plan.value?.toLowerCase() === "up" ? "up" : "down" } };
    case "wait": {
      const ms = Math.min(5000, Math.max(250, Number.parseInt(plan.value ?? "1000", 10) || 1000));
      return { ok: true, action: { type: "wait", ms } };
    }
    case "screenshot":
      return { ok: true, action: { type: "screenshot" } };
    case "finish": {
      if (plan.task_status === "in_progress") return { ok: false, error: "finish requires task_status 'completed' or 'failed'" };
      return { ok: true, action: { type: "finish", status: plan.task_status, reason: plan.thought } };
    }
  }
}

/** Executes a validated action. Elements are addressed only via their data-sl-id handle. */
export async function executeAction(page: Page, action: ValidatedAction) {
  const timeout = config.limits.actionTimeoutMs;
  const locate = (el: ElementInfo) => page.locator(`[data-sl-id="${el.id}"]`).first();
  switch (action.type) {
    case "navigate":
      await page.goto(action.url, { waitUntil: "load" });
      return;
    case "click":
      await locate(action.element).click({ timeout });
      return;
    case "fill":
      await locate(action.element).fill(action.text, { timeout });
      return;
    case "select":
      await locate(action.element).selectOption(action.optionValue, { timeout });
      return;
    case "scroll":
      await page.mouse.wheel(0, action.direction === "down" ? 600 : -600);
      await page.waitForTimeout(300);
      return;
    case "wait":
      await page.waitForTimeout(action.ms);
      return;
    case "screenshot":
    case "finish":
      return;
  }
}

export function actionRecord(action: ValidatedAction): {
  action_type: ActionType;
  target_element_id: string | null;
  target_description: string | null;
  value: string | null;
} {
  switch (action.type) {
    case "navigate":
      return { action_type: "navigate", target_element_id: null, target_description: null, value: action.url };
    case "click":
      return { action_type: "click", target_element_id: action.element.id, target_description: describeElement(action.element), value: null };
    case "fill":
      return {
        action_type: "fill",
        target_element_id: action.element.id,
        target_description: describeElement(action.element),
        // Never persist typed passwords.
        value: action.element.type === "password" ? "•".repeat(Math.min(12, action.text.length)) : action.text,
      };
    case "select":
      return { action_type: "select", target_element_id: action.element.id, target_description: describeElement(action.element), value: action.optionText };
    case "scroll":
      return { action_type: "scroll", target_element_id: null, target_description: null, value: action.direction };
    case "wait":
      return { action_type: "wait", target_element_id: null, target_description: null, value: String(action.ms) };
    case "screenshot":
      return { action_type: "screenshot", target_element_id: null, target_description: null, value: null };
    case "finish":
      return { action_type: "finish", target_element_id: null, target_description: null, value: action.status };
  }
}
