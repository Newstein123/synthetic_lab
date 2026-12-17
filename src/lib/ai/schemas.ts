import { z } from "zod";

const items = (desc: string, min = 2, max = 5) =>
  z.array(z.string().min(1).max(300)).min(min).max(max).describe(desc);

/** Profile shape requested from Gemini (stored as synthetic_users after review). */
export const aiProfile = z.object({
  name: z.string().min(1).max(80).describe("Realistic full name"),
  archetype: z.string().min(1).max(120).describe("Short label, e.g. 'Beginner Freelancer'"),
  background: z.string().min(20).max(1500).describe("2-3 sentences: age, occupation, context, prior tools"),
  experience_level: z.enum(["novice", "intermediate", "expert"]),
  technical_knowledge: z.enum(["low", "medium", "high"]),
  patience: z.enum(["low", "medium", "high"]),
  goals: items("What they want to achieve with the product"),
  motivations: items("Why they care"),
  preferences: items("UI / workflow / pricing preferences"),
  behavioral_traits: items("Observable browsing behaviors, e.g. 'scans instead of reading'", 3, 5),
  testing_objectives: items("Questions this profile helps answer about the product", 1, 4),
  behavior_instructions: z
    .string()
    .min(80)
    .max(1500)
    .describe(
      "Second-person instructions for a browser agent role-playing this user: what they click first, what they avoid, when they give up, what they notice. Must differ materially from other profiles.",
    ),
});
export type AiProfile = z.infer<typeof aiProfile>;

export const aiProfileList = z.object({ profiles: z.array(aiProfile).min(1).max(6) });

export const aiTask = z.object({
  title: z.string().min(3).max(200).describe("Imperative task name, e.g. 'Create an invoice'"),
  instructions: z
    .string()
    .min(10)
    .max(800)
    .describe("Goal-oriented instructions a real user would receive. Do not reveal exact UI paths or button names."),
  success_criteria: z
    .string()
    .min(10)
    .max(500)
    .describe("Observable page state proving success (URL, heading, message, or data visible on screen)"),
});
export const aiTaskList = z.object({ tasks: z.array(aiTask).min(1).max(8) });
