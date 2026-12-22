const settings = {
  title: "Settings",
  description: "Account, integrations, limits and demo data.",
  integrations: "Integrations",
  integrationsDescription: "Credentials live in server environment variables and are never sent to the browser.",
  signedInAs: "Signed in as",
  database: "Database",
  databaseValue: "Supabase (Postgres, row-level security)",
  aiProvider: "AI provider",
  mockProvider: "Mock provider (testing only)",
  notConfigured: "Not configured",
  geminiHint: {
    before: "Add ",
    after: " to the server environment and restart to enable persona generation, simulations, analysis and reports.",
  },
  limits: "Limits",
  limitsDescription: "Applied to every experiment to keep costs and run times predictable.",
  limit: {
    participants: "Participants per experiment",
    questions: "Questions per experiment",
    concurrentRuns: "Concurrent runs per user",
    personasPerGeneration: "Personas per generation",
    attempts: "Attempts per simulated response",
    timeout: "Model call timeout",
  },
  seconds: "{count}s",
  demoData: "Demo data",
  demoDataDescription:
    "The InvoicePro demo is pre-written example content for presentations. It is labelled as demo data everywhere and never presented as Gemini output.",
};
export default settings;
