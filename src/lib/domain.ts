import { z } from "zod";

// Shared domain vocabulary used by validation, AI schemas and the UI.

export const LEVELS = ["low", "medium", "high"] as const;
export const EXPERIENCE_LEVELS = ["novice", "intermediate", "expert"] as const;
export const PRODUCT_STAGES = ["idea", "prototype", "mvp", "launched", "scaling"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;
export const DECISION_STATUSES = ["not_started", "in_progress", "completed"] as const;
/** Language personas answer in and reports are written in, per project. */
export const RESEARCH_LANGUAGES = ["en", "ja"] as const;
export type ResearchLanguage = (typeof RESEARCH_LANGUAGES)[number];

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

/** Japanese question and criteria templates, used for projects whose research language is Japanese. */
export const EXPERIMENT_TEMPLATES_JA: Record<ExperimentType, { questions: string[]; criteria: string[] }> = {
  problem_discovery: {
    questions: [
      "最後にこの課題に直面したときのことを、順を追って教えてください。何が起きましたか？",
      "いまはどのように対処していますか？そのやり方で不満な点は何ですか？",
      "この課題のために、ひと月あたりどのくらいの時間やお金を使っていますか？",
      "以前に試してうまくいかなかったことはありますか？なぜうまくいかなかったのですか？",
      "もし明日この課題がなくなったら、あなたにとって何が変わりますか？",
    ],
    criteria: ["課題の頻度", "課題の深刻さ", "現在の回避策", "乗り換えのきっかけ"],
  },
  concept_evaluation: {
    questions: [
      "このプロダクトが何をするものか、ご自身の言葉で説明してください。",
      "このコンセプトを見て、最初にどう感じましたか？",
      "試してみようと思う理由は何ですか？逆に、試さない理由は何ですか？",
      "コンセプトのどの部分が最も価値があると感じ、どの部分が不要だと感じますか？",
      "登録する前に、どんな疑問が解消されている必要がありますか？",
    ],
    criteria: ["コンセプトのわかりやすさ", "感じる価値", "導入の障壁", "未解決の疑問"],
  },
  feature_preference: {
    questions: [
      "提案された機能のうち、最初に使うのはどれですか？それはなぜですか？",
      "なくなっても困らない機能はどれですか？",
      "これがあれば欠かせないツールになる、という足りない機能はありますか？",
      "仕事にとって重要な順に機能を並べ、1位を選んだ理由を説明してください。",
    ],
    criteria: ["必須の機能", "価値の低い機能", "足りない機能"],
  },
  pricing_exploration: {
    questions: [
      "このようなツールには、いまどのように支払っていますか？価値があるかどうかをどう判断していますか？",
      "無料プラン、月額サブスクリプション、請求書ごとの手数料、買い切りのうち、どの料金体系が好みですか？それはなぜですか？",
      "どのくらいの価格になると高すぎると感じますか？",
      "お金を払ってもよいと思うには、何が含まれている必要がありますか？",
    ],
    criteria: ["好みの料金体系", "価格への敏感さの兆候", "価値の基準", "決定的な不満点"],
  },
  messaging_positioning: {
    questions: [
      "この見出しを読んでください。このプロダクトは何をするもので、誰のためのものだと思いますか？",
      "どのメッセージがいちばん自分に関係があると感じますか？それはなぜですか？",
      "わかりにくい、大げさ、または不快に感じる言葉はありますか？",
      "このプロダクトを同僚に一文で説明するとしたら、どう言いますか？",
    ],
    criteria: ["メッセージのわかりやすさ", "セグメントごとの関連性", "信頼性", "わかりにくい表現"],
  },
  usability_test: {
    questions: ["プロダクトの料金を調べてください。", "アカウントを作成してください。"],
    criteria: ["タスクの完了", "完了までのステップ数", "混乱した箇所", "発生したエラー"],
  },
};

/** Japanese success criteria for the usability task templates (same order as the questions). */
export const USABILITY_TEMPLATE_CRITERIA_JA = [
  "プランの料金が載っているページが表示されている。",
  "アカウントが作成されたことが確認できる、またはログイン後の画面が表示されている。",
];

/** Default success criteria for the usability task templates (same order as the questions). */
export const USABILITY_TEMPLATE_CRITERIA = [
  "A page showing plan prices is visible.",
  "The site confirms that the account was created or shows a signed-in area.",
];

export const isUsability = (type: string) => type === "usability_test";

/**
 * The types a new experiment may use: usability tests only, unless the interview-style types are
 * turned on. An existing experiment keeps its own type.
 */
export function offeredExperimentTypes(researchTypes: boolean, current?: ExperimentType): ExperimentType[] {
  if (researchTypes) return [...EXPERIMENT_TYPES];
  return current && current !== "usability_test" ? ["usability_test", current] : ["usability_test"];
}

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

/** Starting questions, evaluation criteria and (usability only) task success criteria in the research language. */
export function experimentTemplate(type: ExperimentType, language: ResearchLanguage) {
  const { questions, criteria } = language === "ja" ? EXPERIMENT_TEMPLATES_JA[type] : EXPERIMENT_TYPE_INFO[type];
  const success = language === "ja" ? USABILITY_TEMPLATE_CRITERIA_JA : USABILITY_TEMPLATE_CRITERIA;
  return { questions, criteria, successCriteria: isUsability(type) ? success : [] };
}
