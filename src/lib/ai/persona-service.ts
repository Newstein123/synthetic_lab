import { generateStructured } from "./gemini";
import { CUSTOMIZE_SYSTEM, customizePrompt, PERSONA_SYSTEM, personaGenerationPrompt } from "./prompts/personas";
import { aiProfile, aiProfileList, type AiProfile } from "./schemas";

function words(s: string) {
  return new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
}

/** Jaccard similarity on content words — catches near-identical instructions. */
export function similarity(a: string, b: string) {
  const wa = words(a);
  const wb = words(b);
  const inter = [...wa].filter((w) => wb.has(w)).length;
  const union = new Set([...wa, ...wb]).size;
  return union ? inter / union : 0;
}

export function distinctnessProblem(profiles: AiProfile[]): string | null {
  const names = new Set(profiles.map((p) => p.name.toLowerCase()));
  if (names.size !== profiles.length) return "profile names must be unique";
  const archetypes = new Set(profiles.map((p) => p.archetype.toLowerCase()));
  if (archetypes.size !== profiles.length) return "archetypes must be unique";
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      if (similarity(profiles[i].behavior_instructions, profiles[j].behavior_instructions) > 0.6) {
        return `behavior_instructions for "${profiles[i].name}" and "${profiles[j].name}" are too similar; make each profile behave differently`;
      }
      const a = profiles[i];
      const b = profiles[j];
      const sameTraits =
        a.experience_level === b.experience_level &&
        a.technical_knowledge === b.technical_knowledge &&
        a.patience === b.patience;
      if (sameTraits) return `"${a.name}" and "${b.name}" have identical experience, technical knowledge and patience`;
    }
  }
  return null;
}

export async function generateSyntheticUsers(input: {
  target_audience: string;
  product_description: string;
  characteristics: string;
  count: number;
}) {
  const { profiles } = await generateStructured({
    task: "synthetic user generation",
    system: PERSONA_SYSTEM,
    content: personaGenerationPrompt(input),
    schema: aiProfileList,
    temperature: 0.9,
    check: (v) =>
      v.profiles.length !== input.count
        ? `expected exactly ${input.count} profiles, got ${v.profiles.length}`
        : distinctnessProblem(v.profiles),
  });
  return profiles;
}

export async function customizeSyntheticUser(profile: AiProfile, instruction: string) {
  return generateStructured({
    task: "synthetic user customization",
    system: CUSTOMIZE_SYSTEM,
    content: customizePrompt(profile, instruction),
    schema: aiProfile,
    temperature: 0.6,
  });
}
