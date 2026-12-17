import { z } from "zod";
import { plannerOutput, type PlannerOutput } from "@/lib/browser/actions";
import type { SyntheticUserRow, TestTaskRow } from "@/lib/db/types";
import { generateStructured } from "./gemini";
import { PLANNER_SYSTEM, plannerPrompt, VERIFIER_SYSTEM, verifierPrompt } from "./prompts/browser";

export interface PlannerInput {
  persona: SyntheticUserRow;
  objective: string;
  task: TestTaskRow;
  identity: { name: string; email: string; password: string };
  step: number;
  maxSteps: number;
  history: string[];
  observationText: string;
  screenshot: Buffer;
  signal?: AbortSignal;
}

export interface VerifierInput {
  task: TestTaskRow;
  claim: string;
  observationText: string;
  screenshot: Buffer;
  signal?: AbortSignal;
}

export const verifierOutput = z.object({
  completed: z.boolean(),
  evidence: z.string().max(500).describe("Exact visible text/URL supporting the verdict"),
  confidence: z.enum(["low", "medium", "high"]),
});
export type VerifierOutput = z.infer<typeof verifierOutput>;

/** Browser action planning: persona + task + observation → one structured action. */
export async function planNextAction(input: PlannerInput): Promise<PlannerOutput> {
  return generateStructured({
    task: "browser action planning",
    system: PLANNER_SYSTEM,
    content: [
      {
        text: plannerPrompt({
          persona: input.persona,
          objective: input.objective,
          task: input.task,
          identity: input.identity,
          step: input.step,
          maxSteps: input.maxSteps,
          history: input.history,
          observation: input.observationText,
        }),
      },
      { inlineData: { mimeType: "image/jpeg", data: input.screenshot.toString("base64") } },
    ],
    schema: plannerOutput,
    temperature: 0.3,
    fast: true,
    timeoutMs: 45_000,
    signal: input.signal,
  });
}

/** Browser observation analysis: independently checks a "completed" claim against the page. */
export async function verifyTaskCompletion(input: VerifierInput): Promise<VerifierOutput> {
  return generateStructured({
    task: "task completion verification",
    system: VERIFIER_SYSTEM,
    content: [
      { text: verifierPrompt({ task: input.task, claim: input.claim, observation: input.observationText }) },
      { inlineData: { mimeType: "image/jpeg", data: input.screenshot.toString("base64") } },
    ],
    schema: verifierOutput,
    temperature: 0,
    fast: true,
    timeoutMs: 45_000,
    signal: input.signal,
  });
}
