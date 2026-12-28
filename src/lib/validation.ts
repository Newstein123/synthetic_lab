import { z } from "zod";
import {
  DECISION_STATUSES,
  EXPERIMENT_TYPES,
  PRIORITIES,
  PRODUCT_STAGES,
  RESEARCH_LANGUAGES,
  personaProfile,
} from "@/lib/domain";

const text = (max: number) => z.string().trim().max(max);
const uuid = z.uuid();

export const projectInput = z.object({
  name: text(120).min(1, "Project name is required"),
  description: text(4000).default(""),
  industry: text(200).default(""),
  target_market: text(200).default(""),
  target_audience: text(1000).default(""),
  problem_statement: text(4000).default(""),
  product_stage: z.enum(PRODUCT_STAGES).default("idea"),
  research_language: z.enum(RESEARCH_LANGUAGES).default("en"),
  research_objectives: z.array(text(500).min(1)).max(10).default([]),
});
export const projectUpdate = projectInput.partial().extend({
  status: z.enum(["active", "archived"]).optional(),
});

export const personaInput = personaProfile;
export const personaCreate = z.object({
  project_id: uuid,
  profiles: z.array(personaProfile).min(1).max(10),
  source: z.enum(["ai", "manual"]),
});

export const personaGenerateInput = z.object({
  project_id: uuid,
  target_audience: text(1000).min(1, "Target audience is required"),
  industry: text(200).default(""),
  market: text(200).default(""),
  context: text(3000).default(""),
  count: z.number().int().min(1).max(8),
});

export const personaRegenerateInput = z.object({
  instruction: text(1000).default(""),
});

export const testTargetInput = z.object({
  test_url: z.url({ protocol: /^https?$/, message: "Enter a full http(s) URL" }).max(500),
  test_allowed_domains: z.array(text(253).min(1)).min(1).max(10),
  authorization_confirmed: z.literal(true, { error: "Confirm that you are authorized to test this website" }),
  test_authorization_note: text(500).default(""),
});

export const testAccessInput = z
  .object({ rotate_access_token: z.literal(true).optional(), auto_approve: z.boolean().optional() })
  .refine((v) => v.rotate_access_token || v.auto_approve !== undefined, { message: "Nothing to change" });

/** One input for the hidden login browser (page coordinates in its 1280×800 viewport). */
export const liveInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("click"), x: z.number().int().min(0).max(1280), y: z.number().int().min(0).max(800) }),
  z.object({ kind: z.literal("type"), text: z.string().min(1).max(500) }),
  z.object({ kind: z.literal("key"), key: z.enum(["Enter", "Tab", "Backspace", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Delete", "Space"]) }),
  z.object({ kind: z.literal("scroll"), dy: z.number().int().min(-2000).max(2000) }),
  z.object({ kind: z.literal("back") }),
]);

export const approvalInput = z.object({
  response_id: uuid,
  decision: z.enum(["approved", "denied"]),
});

export const experimentInput = z.object({
  project_id: uuid,
  name: text(160).min(1, "Experiment name is required"),
  type: z.enum(EXPERIMENT_TYPES),
  objective: text(2000).default(""),
  hypothesis: text(2000).default(""),
  additional_context: text(6000).default(""),
  evaluation_criteria: z.array(text(300).min(1)).max(10).default([]),
  questions: z.array(text(1000).min(1, "Questions cannot be empty")).min(1, "Add at least one question").max(12),
  /** Usability tests: one completion condition per task, aligned with `questions`. */
  success_criteria: z.array(text(500)).max(12).default([]),
  max_steps_per_task: z.number().int().min(3).max(25).default(12),
  /** Usability tests: start every participant logged in with one of the project's saved test logins. */
  use_test_session: z.boolean().default(false),
  test_session_id: uuid.nullable().default(null),
  participant_ids: z.array(uuid).max(8).default([]),
});
export const experimentUpdate = experimentInput.omit({ project_id: true }).partial();

/** A flow: usability tests of one project run in order, each with its own login. */
export const flowInput = z.object({
  project_id: uuid,
  name: text(160).min(1, "Give the flow a name"),
  stop_on_failure: z.boolean().default(true),
  experiment_ids: z.array(uuid).min(1, "Add at least one usability test").max(10, "A flow can have at most 10 steps"),
});
export const flowUpdate = flowInput.omit({ project_id: true }).partial();

export const linkCheckInput = z.object({
  /** Where to start; defaults to the project's website address. Must be on its allowed domains. */
  start_url: z.string().trim().max(2048).optional().default(""),
  /** Crawl with this saved test login, so signed-in pages are checked too. */
  login_id: uuid.nullable().default(null),
  max_pages: z.coerce.number().int().min(10, "Check at least 10 pages").max(500, "A link check opens at most 500 pages").default(200),
});

export const questionSuggestInput = z.object({
  project_id: uuid,
  type: z.enum(EXPERIMENT_TYPES),
  objective: text(2000).default(""),
  hypothesis: text(2000).default(""),
  additional_context: text(6000).default(""),
});

export const decisionInput = z.object({
  project_id: uuid,
  finding_id: uuid.nullable().default(null),
  title: text(200).min(1, "Title is required"),
  description: text(4000).default(""),
  next_step: text(1000).default(""),
  priority: z.enum(PRIORITIES).default("medium"),
  status: z.enum(DECISION_STATUSES).default("not_started"),
});
export const decisionUpdate = decisionInput.omit({ project_id: true }).partial();

export const stimulusCaption = z
  .string()
  .trim()
  .min(1, "Describe what this screen shows")
  .max(300, "Keep the description under 300 characters");
