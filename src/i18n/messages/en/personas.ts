// Synthetic User Studio: persona list, editor and AI generation.
const personas = {
  metaTitle: "Synthetic Users",
  title: "Synthetic User Studio",
  description:
    "AI-simulated customer profiles. Each profile is versioned, and every simulation uses a frozen snapshot of the version it ran with.",
  noProjectTitle: "Create a project first",
  noProjectDescription: "Synthetic users belong to a research project, so they share its product context.",
  newProject: "New project",

  // Similarity warnings
  similarToExisting: "Similar to {name}: they {reason}.",
  similarToDraft: "Similar to {name}: {reason}.",
  reasonShare: "share {percent}% of their motivations, pain points and preferences",
  reasonIdentical: "have identical experience, technical knowledge and budget sensitivity, with overlapping motivations",

  // Studio
  project: "Project",
  createManually: "Create manually",
  generateWithAi: "Generate with AI",
  emptyTitle: "No synthetic users in {project} yet",
  emptyDescription:
    "Generate a diverse set of customer profiles with AI, or create them by hand. You need at least one to run an experiment.",
  edit: "Edit",
  deleteTitle: "Delete {name}?",
  deleteDescription:
    "The profile is removed from this project and from draft experiments. Past simulation runs keep the frozen snapshot they used.",

  // Card
  occupationNotSet: "Occupation not set",
  selectPersona: "Select {name}",
  experienceShort: "Experience",
  techShort: "Tech",
  budgetShort: "Budget sens.",
  motivations: "Motivations",
  painPoints: "Pain points",
  decisionFactors: "Decision factors",

  // Generate dialog
  generateTitle: "Generate synthetic users",
  generateDescription:
    "The AI drafts distinct customer profiles. They are simulations, not real people. Review them before saving.",
  geminiNotConfigured: "Gemini is not configured.",
  geminiNotConfiguredBefore: "Add",
  geminiNotConfiguredAfter: "to the server environment and restart to enable AI generation. You can still create profiles manually.",
  mockProviderNotice:
    "These drafts come from the deterministic mock provider (testing mode), not Gemini. They will be labelled as demo data.",
  savedCount: { one: "Saved {count} synthetic user", other: "Saved {count} synthetic users" },
  adjustInputs: "Adjust inputs",
  saveProfiles: { one: "Save {count} profile", other: "Save {count} profiles" },
  targetAudience: "Target audience",
  targetAudiencePlaceholder: "e.g. Freelancers and small service businesses",
  industry: "Industry",
  market: "Market",
  numberOfPersonas: "Number of personas",
  productContext: "Relevant product context",
  productContextPlaceholder:
    "e.g. Include at least one very price-sensitive user and one who already uses accounting software",
  generating: "Generating…",
  generateCount: { one: "Generate {count} persona", other: "Generate {count} personas" },

  // Editor
  goals: "Goals",
  preferences: "Preferences",
  behavioralTraits: "Behavioral characteristics",
  regeneratedToast: "Draft regenerated. Review it, then save to create a new version.",
  profileSaved: "Profile saved",
  created: "Synthetic user created",
  editTitle: "Edit {name}",
  createTitle: "Create synthetic user",
  editDescription: "Saving changes creates version {version}. Past simulations keep the version they used.",
  createDescription: "Give each profile distinct motivations, constraints and preferences, not just a different name.",
  regeneratedNotice:
    "This form now contains an AI-regenerated draft. Nothing has been saved yet: review the changes and save to keep them, or cancel to discard.",
  nameLabel: "Name or identifier",
  occupation: "Occupation",
  ageRange: "Age range",
  optional: "(optional)",
  ageRangePlaceholder: "e.g. 25-34",
  experienceLevel: "Experience level",
  technicalKnowledge: "Technical knowledge",
  budgetSensitivity: "Budget sensitivity",
  background: "Background",
  onePerLine: "(one per line)",
  regenerateTitle: "Regenerate this profile",
  regenerateHint: "Creates a draft from the current profile. You review it before anything is saved.",
  regeneratePlaceholder: "Optional: e.g. make them more price-conscious",
  regenerateDraft: "Regenerate draft",
  regenerateDisabled: "Set GEMINI_API_KEY on the server to enable regeneration.",
  versionsUsed: "Versions used in simulations",
  notUsedYet: "Not used in a simulation yet.",
  frozenSnapshot: "v{version} · frozen {date}",
  saveProfile: "Save profile",
};
export default personas;
