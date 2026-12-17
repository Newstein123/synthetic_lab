import type { PersonaProfile } from "@/lib/domain";
import { similarity } from "./text";

/** Text that defines how a persona thinks: what makes two personas meaningfully different. */
function perspective(p: PersonaProfile) {
  return [...p.motivations, ...p.pain_points, ...p.preferences, ...p.decision_factors, ...p.behavioral_traits].join(". ");
}

export interface SimilarPair {
  a: number;
  b: number;
  score: number;
  reason: string;
}

export const SIMILARITY_THRESHOLD = 0.45;

/** Pairs of personas that differ mostly by name/occupation. Indices refer to the input array. */
export function findSimilarPersonas(profiles: PersonaProfile[], threshold = SIMILARITY_THRESHOLD): SimilarPair[] {
  const pairs: SimilarPair[] = [];
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      const a = profiles[i];
      const b = profiles[j];
      const score = similarity(perspective(a), perspective(b));
      const sameLevels =
        a.experience_level === b.experience_level &&
        a.technical_knowledge === b.technical_knowledge &&
        a.budget_sensitivity === b.budget_sensitivity;
      if (score >= threshold) {
        pairs.push({ a: i, b: j, score, reason: `share ${Math.round(score * 100)}% of their motivations, pain points and preferences` });
      } else if (sameLevels && score >= threshold * 0.6) {
        pairs.push({ a: i, b: j, score, reason: "have identical experience, technical knowledge and budget sensitivity, with overlapping motivations" });
      }
    }
  }
  return pairs;
}

/** Problem statement for the persona generator's corrective retry, or null when the set is diverse. */
export function diversityProblem(profiles: PersonaProfile[]): string | null {
  const names = new Set(profiles.map((p) => p.name.trim().toLowerCase()));
  if (names.size !== profiles.length) return "persona names must be unique";
  const pair = findSimilarPersonas(profiles)[0];
  if (!pair) return null;
  return `"${profiles[pair.a].name}" and "${profiles[pair.b].name}" ${pair.reason}. Make their motivations, constraints, pain points and preferences meaningfully different.`;
}

export interface RepetitionGroup {
  questionKey: string;
  responseIds: string[];
  score: number;
}

/**
 * Responses to the same question from different personas that are nearly
 * identical, which suggests the simulation collapsed into one perspective.
 */
export function findRepetitiveResponses(
  responses: { id: string; questionKey: string; text: string }[],
  threshold = 0.6,
): RepetitionGroup[] {
  const byQuestion = new Map<string, typeof responses>();
  for (const r of responses) byQuestion.set(r.questionKey, [...(byQuestion.get(r.questionKey) ?? []), r]);
  const groups: RepetitionGroup[] = [];
  for (const [questionKey, list] of byQuestion) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const score = similarity(list[i].text, list[j].text);
        if (score >= threshold) groups.push({ questionKey, responseIds: [list[i].id, list[j].id], score });
      }
    }
  }
  return groups;
}
