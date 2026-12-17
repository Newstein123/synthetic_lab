import { z } from "zod";

// Shared domain vocabulary used by validation, AI schemas and the UI.

export const LEVELS = ["low", "medium", "high"] as const;
export const EXPERIENCE_LEVELS = ["novice", "intermediate", "expert"] as const;
export const PRODUCT_STAGES = ["idea", "prototype", "mvp", "launched", "scaling"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;
export const DECISION_STATUSES = ["not_started", "in_progress", "completed"] as const;

export const PRODUCT_STAGE_LABELS: Record<(typeof PRODUCT_STAGES)[number], string> = {
  idea: "Idea",
  prototype: "Prototype",
  mvp: "MVP",
  launched: "Launched",
  scaling: "Scaling",
};

export const DECISION_STATUS_LABELS: Record<(typeof DECISION_STATUSES)[number], string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

const shortText = (max: number) => z.string().trim().max(max);
const list = (maxItems: number, maxLen = 300) => z.array(shortText(maxLen).min(1)).max(maxItems);

/** The editable profile of a synthetic user. Snapshots store exactly this shape. */
export const personaProfile = z.object({
  name: shortText(120).min(1),
  occupation: shortText(200),
  age_range: shortText(40).nullable(),
  experience_level: z.enum(EXPERIENCE_LEVELS),
  technical_knowledge: z.enum(LEVELS),
  budget_sensitivity: z.enum(LEVELS),
  background: shortText(4000),
  goals: list(10),
  motivations: list(10),
  pain_points: list(10),
  preferences: list(10),
  decision_factors: list(10),
  behavioral_traits: list(10),
});
export type PersonaProfile = z.infer<typeof personaProfile>;

export const PROFILE_FIELDS = Object.keys(personaProfile.shape) as (keyof PersonaProfile)[];

/** True when any profile field differs; used to decide whether an edit creates a new version. */
export function profileChanged(before: PersonaProfile, after: PersonaProfile) {
  return PROFILE_FIELDS.some((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

export function toProfile(row: Record<string, unknown>): PersonaProfile {
  return personaProfile.parse(Object.fromEntries(PROFILE_FIELDS.map((k) => [k, row[k] ?? null])));
}

// ── Experiments ────────────────────────────────────────────────────────

export const EXPERIMENT_TYPES = [
  "problem_discovery",
  "concept_evaluation",
  "feature_preference",
  "pricing_exploration",
  "messaging_positioning",
  "usability_test",
] as const;
export type ExperimentType = (typeof EXPERIMENT_TYPES)[number];

export const EXPERIMENT_TYPE_INFO: Record<
  ExperimentType,
  { label: string; description: string; questions: string[]; criteria: string[] }
> = {
  problem_discovery: {
    label: "Problem Discovery",
    description: "Explore how customers experience the problem today, before proposing a solution.",
    questions: [
      "Walk me through the last time you dealt with this problem. What happened?",
      "What do you currently use to handle it, and what do you dislike about that approach?",
      "How much time or money does this problem cost you in a typical month?",
      "What have you tried before that didn't work, and why?",
      "If this problem disappeared tomorrow, what would change for you?",
    ],
    criteria: ["Problem frequency", "Problem severity", "Current workarounds", "Switching triggers"],
  },
  concept_evaluation: {
    label: "Product Concept Evaluation",
    description: "Get reactions to a product concept: clarity, relevance, and reasons to adopt or reject it.",
    questions: [
      "In your own words, what does this product do?",
      "What is your first reaction to this concept?",
      "What would make you try it, and what would stop you?",
      "Which part of the concept feels most valuable, and which feels unnecessary?",
      "What questions would you need answered before signing up?",
    ],
    criteria: ["Concept clarity", "Perceived value", "Adoption barriers", "Open questions"],
  },
  feature_preference: {
    label: "Feature Preference Research",
    description: "Understand which features matter most, which are nice-to-have, and which are irrelevant.",
    questions: [
      "Which of the proposed features would you use first, and why?",
      "Which feature would you not miss if it were removed?",
      "Is there something missing that would make this a must-have for you?",
      "Rank the features from most to least important for your work, and explain the top choice.",
    ],
    criteria: ["Must-have features", "Low-value features", "Missing capabilities"],
  },
  pricing_exploration: {
    label: "Pricing Exploration",
    description: "Explore price perceptions and packaging preferences. Simulated answers are not willingness to pay.",
    questions: [
      "How do you currently pay for tools like this, and how do you decide if they are worth it?",
      "Which pricing model would you prefer: free tier, monthly subscription, per-invoice fee, or one-time payment? Why?",
      "At what point would this feel too expensive for you?",
      "What would need to be included for you to consider paying for it?",
    ],
    criteria: ["Preferred pricing model", "Price sensitivity signals", "Value anchors", "Deal-breakers"],
  },
  messaging_positioning: {
    label: "Messaging and Positioning Evaluation",
    description: "Test how headlines, value propositions and positioning land with different customers.",
    questions: [
      "Read this headline. What do you think the product does, and who is it for?",
      "Which of the messages feels most relevant to you, and why?",
      "Is there any wording that feels confusing, exaggerated or off-putting?",
      "How would you describe this product to a colleague in one sentence?",
    ],
    criteria: ["Message clarity", "Relevance by segment", "Credibility", "Confusing wording"],
  },
  usability_test: {
    label: "Usability Test (live website)",
    description:
      "Synthetic participants use your real, authorized website in an isolated browser and try to complete tasks. Every finding links to recorded actions and screenshots.",
    questions: ["Find out how much the product costs.", "Create an account."],
    criteria: ["Task completion", "Steps to complete", "Points of confusion", "Errors encountered"],
  },
};

/** Default success criteria for the usability task templates (same order as the questions). */
export const USABILITY_TEMPLATE_CRITERIA = [
  "A page showing plan prices is visible.",
  "The site confirms that the account was created or shows a signed-in area.",
];

export const isUsability = (type: string) => type === "usability_test";

export const FINDING_TYPES = [
  "theme",
  "need",
  "pain_point",
  "preference",
  "pricing",
  "objection",
  "opportunity",
  "contradiction",
  "gap",
  "data_quality",
] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

export const FINDING_TYPE_LABELS: Record<FindingType, string> = {
  theme: "Common theme",
  need: "Customer need",
  pain_point: "Pain point",
  preference: "Feature preference",
  pricing: "Pricing concern",
  objection: "Objection",
  opportunity: "Opportunity",
  contradiction: "Contradiction",
  gap: "Unanswered question",
  data_quality: "Data quality",
};
