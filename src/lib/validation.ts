import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);
const list = z.array(z.string().trim().min(1).max(300)).max(12);

export const applicationInput = z.object({
  name: text(120).min(1).default("Web app"),
  base_url: z.url({ protocol: /^https?$/ }).max(2048),
  allowed_domains: z.array(text(253).min(1)).max(10).optional(),
  authorization_confirmed: z.literal(true, {
    error: "Confirm that you own or are authorized to test this website",
  }),
  authorized_by: text(120).default(""),
  test_account_notes: text(1000).default(""),
});

export const projectInput = z.object({
  name: text(120).min(1, "Project name is required"),
  description: text(2000).default(""),
  application: applicationInput,
});

export const projectUpdate = z.object({
  name: text(120).min(1).optional(),
  description: text(2000).optional(),
  status: z.enum(["active", "archived"]).optional(),
  application: applicationInput.optional(),
});

export const syntheticUserInput = z.object({
  project_id: z.uuid().nullable().default(null),
  name: text(80).min(1, "Name is required"),
  archetype: text(120).min(1, "Archetype is required"),
  avatar_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  background: text(1500).default(""),
  experience_level: z.enum(["novice", "intermediate", "expert"]),
  technical_knowledge: z.enum(["low", "medium", "high"]),
  patience: z.enum(["low", "medium", "high"]).default("medium"),
  goals: list.default([]),
  motivations: list.default([]),
  preferences: list.default([]),
  behavioral_traits: list.default([]),
  testing_objectives: list.default([]),
  behavior_instructions: text(3000).default(""),
  source: z.enum(["ai_generated", "manual", "duplicated"]).default("manual"),
});

export const syntheticUserUpdate = syntheticUserInput.partial().omit({ source: true });

export const taskInput = z.object({
  id: z.uuid().optional(),
  title: text(200).min(1, "Task title is required"),
  instructions: text(2000).default(""),
  success_criteria: text(1000).min(1, "Describe how completion is recognized"),
});

export const scenarioInput = z.object({
  project_id: z.uuid(),
  application_id: z.uuid().nullable().default(null),
  name: text(160).min(1, "Scenario name is required"),
  objective: text(2000).default(""),
  max_steps_per_task: z.number().int().min(3).max(40).default(15),
  synthetic_user_ids: z.array(z.uuid()).max(10).default([]),
  tasks: z.array(taskInput).max(10).default([]),
});

export const scenarioUpdate = scenarioInput.omit({ project_id: true }).partial();

export type ProjectInput = z.infer<typeof projectInput>;
export type SyntheticUserInput = z.infer<typeof syntheticUserInput>;
export type ScenarioInput = z.infer<typeof scenarioInput>;
export type TaskInput = z.infer<typeof taskInput>;
