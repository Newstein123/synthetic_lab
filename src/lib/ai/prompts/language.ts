import type { ResearchLanguage } from "@/lib/domain";

/**
 * Appended to a prompt's user text. Empty for English, so English prompts are
 * unchanged; for Japanese it asks for Japanese prose but untouched JSON keys,
 * enum values and references, which the schemas and code depend on.
 */
export function outputLanguage(language: ResearchLanguage | undefined) {
  if (language !== "ja") return "";
  return `

OUTPUT LANGUAGE
Write every human-readable text value (answers, reasoning, titles, observations, summaries, names of
people where you create them, and so on) in natural Japanese (日本語), as a native speaker would.
Keep JSON keys, enum values, IDs and references such as "R12", "F3" or "S2" exactly as specified.
Quote on-screen text and labels from websites or screens in their original language.`;
}
