// Labels for the shared vocabulary in src/lib/domain.ts.
const domain = {
  productStage: { idea: "Idea", prototype: "Prototype", mvp: "MVP", launched: "Launched", scaling: "Scaling" },
  decisionStatus: { not_started: "Not started", in_progress: "In progress", completed: "Completed" },
  priority: { high: "High", medium: "Medium", low: "Low" },
  level: { low: "Low", medium: "Medium", high: "High" },
  experienceLevel: { novice: "Novice", intermediate: "Intermediate", expert: "Expert" },
  experimentType: {
    problem_discovery: {
      label: "Problem Discovery",
      description: "Explore how customers experience the problem today, before proposing a solution.",
    },
    concept_evaluation: {
      label: "Product Concept Evaluation",
      description: "Get reactions to a product concept: clarity, relevance, and reasons to adopt or reject it.",
    },
    feature_preference: {
      label: "Feature Preference Research",
      description: "Understand which features matter most, which are nice-to-have, and which are irrelevant.",
    },
    pricing_exploration: {
      label: "Pricing Exploration",
      description: "Explore price perceptions and packaging preferences. Simulated answers are not willingness to pay.",
    },
    messaging_positioning: {
      label: "Messaging and Positioning Evaluation",
      description: "Test how headlines, value propositions and positioning land with different customers.",
    },
    usability_test: {
      label: "Usability Test (live website)",
      description:
        "Synthetic participants use your real, authorized website in an isolated browser and try to complete tasks. Every finding links to recorded actions and screenshots.",
    },
  },
  findingType: {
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
  },
  researchLanguage: { en: "English", ja: "Japanese" },
};
export default domain;
