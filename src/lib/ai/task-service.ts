import { generateStructured } from "./gemini";
import { TASK_SYSTEM } from "./prompts/tasks";
import { aiTaskList } from "./schemas";

export async function generateTasks(input: {
  projectName: string;
  productDescription: string;
  baseUrl: string;
  objective: string;
  existingTasks: string[];
  count: number;
}) {
  const { tasks } = await generateStructured({
    task: "task generation",
    system: TASK_SYSTEM,
    content: `Product: ${input.projectName}
Description: ${input.productDescription || "(none)"}
Website under test: ${input.baseUrl}
Scenario objective: ${input.objective || "(general first-time usability)"}
Tasks already in the scenario (do not duplicate): ${input.existingTasks.length ? input.existingTasks.join("; ") : "none"}

Suggest ${input.count} additional tasks. Return JSON: { "tasks": [...] }`,
    schema: aiTaskList,
    temperature: 0.7,
  });
  return tasks.slice(0, input.count);
}
