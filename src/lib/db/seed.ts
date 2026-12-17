import { config } from "@/lib/config";
import type { DataStore } from "./store";
import type {
  BrowserActionRow,
  BrowserSessionRow,
  FindingRow,
  RecommendationRow,
  SyntheticUserRow,
  TaskResult,
  TestTaskRow,
} from "./types";

const id = () => crypto.randomUUID();

export const DEMO_PROJECT_NAME = "InvoicePro";

export async function seedIfEmpty(store: DataStore) {
  if ((await store.count("users")) === 0) {
    await store.insert("users", [
      {
        id: id(),
        email: "founder@example.com",
        name: "Workspace Owner",
        created_at: new Date().toISOString(),
      },
    ]);
  }
  if ((await store.count("projects")) > 0) return;
  await seedDemo(store);
}

export async function seedDemo(store: DataStore) {
  const [owner] = await store.list("users", undefined, { limit: 1 });
  const base = Date.now() - 1000 * 60 * 60 * 26;
  const at = (minutes: number) => new Date(base + minutes * 60_000).toISOString();

  const projectId = id();
  await store.insert("projects", [
    {
      id: projectId,
      owner_id: owner.id,
      name: DEMO_PROJECT_NAME,
      description:
        "Invoicing software for freelancers and small businesses. Demo project — the target website is the bundled InvoicePro sandbox app.",
      status: "active",
      is_demo: true,
      created_at: at(0),
      updated_at: at(0),
    },
  ]);

  const appId = id();
  await store.insert("applications", [
    {
      id: appId,
      project_id: projectId,
      name: "InvoicePro sandbox",
      base_url: `${config.appUrl}/sandbox/invoicepro`,
      allowed_domains: [new URL(config.appUrl).hostname],
      authorization_confirmed: true,
      authorized_by: "SyntheticLab (bundled sandbox)",
      test_account_notes:
        "Sandbox stores data in the isolated browser context only. Synthetic users register with generated example.test emails.",
      created_at: at(0),
      updated_at: at(0),
    },
  ]);

  const personas: Omit<SyntheticUserRow, "id" | "created_at" | "updated_at">[] = [
    {
      project_id: projectId,
      name: "Maya Lin",
      archetype: "Beginner Freelancer",
      avatar_color: "#7c3aed",
      background:
        "26-year-old illustrator who just went freelance. Has never used invoicing software; previously sent invoices as Word documents.",
      experience_level: "novice",
      technical_knowledge: "low",
      patience: "medium",
      goals: ["Get paid on time by her first two clients", "Send a professional-looking invoice"],
      motivations: ["Look credible to clients", "Avoid spreadsheet admin"],
      preferences: ["Plain language over jargon", "Guided step-by-step flows", "Free plan if possible"],
      behavioral_traits: [
        "Reads labels literally",
        "Hesitates before clicking unfamiliar icons",
        "Looks for the word 'Invoice' explicitly",
      ],
      testing_objectives: [
        "Can a first-time user discover how to create an invoice without help?",
        "Are form errors understandable to a non-expert?",
      ],
      behavior_instructions:
        "Act like a first-time user. Only click elements whose text clearly matches your goal; avoid icon-only buttons unless nothing else fits. Read helper text and error messages carefully and react to them literally. If a term is unfamiliar (e.g. 'billing document'), say so in your confusion note before trying it.",
      source: "demo",
      is_demo: true,
    },
    {
      project_id: projectId,
      name: "Daniel Okafor",
      archetype: "Experienced Business Owner",
      avatar_color: "#2563eb",
      background:
        "45-year-old owner of a 12-person consultancy. Has used QuickBooks-style tools for 15 years and is evaluating a switch.",
      experience_level: "expert",
      technical_knowledge: "high",
      patience: "low",
      goals: ["Evaluate if the tool is fast enough for weekly invoicing", "Compare plan prices quickly"],
      motivations: ["Save team time", "Predictable pricing"],
      preferences: ["Keyboard-efficient flows", "Dense information", "Pricing visible upfront"],
      behavioral_traits: [
        "Scans instead of reading",
        "Expects standard conventions (Pricing in header, Invoices in nav)",
        "Abandons flows that need more than a few extra steps",
      ],
      testing_objectives: [
        "How many steps does an experienced user need to issue an invoice?",
        "Is pricing discoverable within a few seconds?",
      ],
      behavior_instructions:
        "Move fast and take the most direct path you expect from industry-standard tools. Expect 'Pricing' in the top navigation and 'Invoices' in the sidebar; when a convention is broken, note it as friction. Do not read long paragraphs. If a flow needs more than 3 unexpected steps, record frustration in your confusion note.",
      source: "demo",
      is_demo: true,
    },
    {
      project_id: projectId,
      name: "Priya Shah",
      archetype: "Student Entrepreneur",
      avatar_color: "#0d9488",
      background:
        "20-year-old business student running a small tutoring side business. Mobile-first, comfortable with consumer apps, price-sensitive.",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      patience: "high",
      goals: ["Find a free or cheap plan", "Invoice parents for tutoring sessions"],
      motivations: ["Keep costs at zero", "Look professional despite being a student"],
      preferences: ["Consumer-app style UI", "Clear free tier", "Minimal required fields"],
      behavioral_traits: [
        "Explores freely, clicks around to learn",
        "Checks pricing early before committing",
        "Tries icons and menus to see what they do",
      ],
      testing_objectives: [
        "Is the free tier clear to a price-sensitive user?",
        "Do exploratory users find features through browsing?",
      ],
      behavior_instructions:
        "Explore the interface the way a curious consumer-app user would: try menus and icon buttons to learn what they do. Care a lot about cost — notice whether prices and the free plan are clear. Use simple test values (one line item, small amounts).",
      source: "demo",
      is_demo: true,
    },
  ];
  const personaRows: SyntheticUserRow[] = personas.map((p) => ({
    ...p,
    id: id(),
    created_at: at(2),
    updated_at: at(2),
  }));
  await store.insert("synthetic_users", personaRows);

  const scenarioId = id();
  await store.insert("test_scenarios", [
    {
      id: scenarioId,
      project_id: projectId,
      application_id: appId,
      name: "First-run onboarding & invoicing",
      objective:
        "Evaluate whether new users can sign up, orient themselves, create their first invoice and find subscription pricing without assistance.",
      max_steps_per_task: 15,
      is_demo: true,
      created_at: at(5),
      updated_at: at(5),
    },
  ]);
  await store.insert(
    "scenario_synthetic_users",
    personaRows.map((p) => ({ id: id(), scenario_id: scenarioId, synthetic_user_id: p.id, created_at: at(5) })),
  );

  const taskDefs = [
    {
      title: "Register an account",
      instructions: "Starting from the InvoicePro homepage, sign up for a new account using the provided test identity.",
      success_criteria: "The account is created and the signed-in dashboard is shown (a welcome message is visible).",
    },
    {
      title: "Navigate the dashboard",
      instructions: "Explore the dashboard and find the area where your invoices are listed and managed.",
      success_criteria: "The page that lists invoices / billing documents is open.",
    },
    {
      title: "Create an invoice",
      instructions:
        "Create an invoice for a new client with one line item (e.g. 'Logo design', quantity 1, rate 250). Issue or save it.",
      success_criteria:
        "An invoice (not a quote) with at least one line item is saved and its detail page shows an invoice number starting with INV-.",
    },
    {
      title: "Find subscription pricing",
      instructions: "Find out how much InvoicePro costs and what the free plan includes.",
      success_criteria: "A page listing the subscription plans and their monthly prices is displayed.",
    },
  ];
  const tasks: TestTaskRow[] = taskDefs.map((t, position) => ({
    ...t,
    id: id(),
    scenario_id: scenarioId,
    position,
    created_at: at(6),
    updated_at: at(6),
  }));
  await store.insert("test_tasks", tasks);

  await seedDemoRun(store, { projectId, scenarioId, personas: personaRows, tasks, at });
}

/**
 * Illustrative run used to show the results UI before a live run exists.
 * Marked mode="demo"/is_demo=true and rendered with a DEMO DATA banner;
 * it has no screenshots because no browser actually executed it.
 */
async function seedDemoRun(
  store: DataStore,
  ctx: {
    projectId: string;
    scenarioId: string;
    personas: SyntheticUserRow[];
    tasks: TestTaskRow[];
    at: (m: number) => string;
  },
) {
  const { projectId, scenarioId, personas, tasks, at } = ctx;
  const runId = id();
  const sandbox = `${config.appUrl}/sandbox/invoicepro`;
  const [maya, daniel, priya] = personas;
  const [register, navigate, invoice, pricing] = tasks;

  type Step = [
    task: TestTaskRow,
    type: BrowserActionRow["action_type"],
    target: string | null,
    value: string | null,
    url: string,
    reasoning: string,
    confusion: string | null,
    outcome?: BrowserActionRow["outcome"],
    error?: string,
  ];
  const scripts: Record<string, { steps: Step[]; results: Record<string, [TaskResult["status"], string]> }> = {
    [maya.id]: {
      steps: [
        [register, "click", "link \"Start free trial\"", null, sandbox, "The homepage has a 'Start free trial' button which sounds like sign up.", null],
        [register, "fill", "input \"Full name\"", "Maya Lin", `${sandbox}/signup`, "Fill in my name first.", null],
        [register, "fill", "input \"Work email\"", "maya.demo@example.test", `${sandbox}/signup`, "Use the test email.", "I'm a freelancer — do I have a 'work' email? Using my normal one."],
        [register, "fill", "input \"Password\"", "••••••", `${sandbox}/signup`, "Enter a password.", null],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit the form.", null],
        [register, "fill", "input \"Password\"", "••••••••••", `${sandbox}/signup`, "The form says 'Invalid password' but not why. Trying a longer one.", "The error doesn't tell me what's wrong with my password."],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit again.", null, "success"],
        [register, "fill", "input \"Password\"", "••••••••••1", `${sandbox}/signup`, "Still invalid. I noticed tiny grey text saying it needs a number.", "The rule is hidden in very small text under the field."],
        [register, "click", "checkbox \"I agree to the terms\"", null, `${sandbox}/signup`, "Tick the terms box.", null],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit again.", null],
        [register, "finish", null, null, `${sandbox}/app`, "I see 'Welcome, Maya' — account created.", null],
        [navigate, "click", "link \"Home\"", null, `${sandbox}/app`, "Looking for 'Invoices' in the sidebar. I only see Home, Billing documents, Contacts, Settings.", "I can't find anything called 'Invoices'."],
        [navigate, "click", "link \"Settings\"", null, `${sandbox}/app`, "Maybe invoices are configured in Settings?", "Not sure where invoices live."],
        [navigate, "click", "link \"Billing documents\"", null, `${sandbox}/app/settings`, "'Billing documents' might mean invoices.", "'Billing documents' is jargon to me."],
        [navigate, "finish", null, null, `${sandbox}/app/documents`, "This page lists documents and mentions invoices and quotes.", null],
        [invoice, "click", "button \"New document\"", null, `${sandbox}/app/documents`, "Create a new document.", null],
        [invoice, "fill", "input \"Description\"", "Logo design", `${sandbox}/app/documents/new`, "Add line item.", null],
        [invoice, "fill", "input \"Rate\"", "250", `${sandbox}/app/documents/new`, "Add rate.", null],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Issue it.", null],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Error: 'Select a client'. The client dropdown is empty.", "There are no clients to choose and I don't see how to add one."],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Trying again.", "I'm stuck on the client field."],
        [invoice, "finish", null, null, `${sandbox}/app/documents/new`, "I couldn't find how to add a client, so I can't create the invoice.", null],
        [pricing, "click", "link \"Billing documents\"", null, `${sandbox}/app/documents/new`, "Maybe billing is where pricing is?", "I expected a Pricing link."],
        [pricing, "scroll", null, "down", `${sandbox}/app/documents`, "Scrolling for pricing info.", null],
        [pricing, "navigate", null, sandbox, sandbox, "Go back to the homepage to look for pricing.", null],
        [pricing, "scroll", null, "down", sandbox, "Scroll to the footer.", null],
        [pricing, "click", "link \"Plans\"", null, sandbox, "Found 'Plans' in the footer.", "Pricing was only in the footer under 'Plans'."],
        [pricing, "finish", null, null, `${sandbox}/plans`, "Plans page shows Starter $0, Pro $19, Business $49.", null],
      ],
      results: {
        [register.id]: ["completed", "Dashboard welcome message shown after third submission."],
        [navigate.id]: ["completed", "Reached Billing documents after visiting Home and Settings."],
        [invoice.id]: ["failed", "Could not add a client; submission blocked by 'Select a client'."],
        [pricing.id]: ["completed", "Found plans page via footer 'Plans' link."],
      },
    },
    [daniel.id]: {
      steps: [
        [register, "click", "link \"Start free trial\"", null, sandbox, "Sign up.", null],
        [register, "fill", "input \"Full name\"", "Daniel Okafor", `${sandbox}/signup`, "Name.", null],
        [register, "fill", "input \"Work email\"", "daniel.demo@example.test", `${sandbox}/signup`, "Email.", null],
        [register, "fill", "input \"Password\"", "••••••••••1", `${sandbox}/signup`, "Strong password.", null],
        [register, "click", "checkbox \"I agree to the terms\"", null, `${sandbox}/signup`, "Terms.", null],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit.", null],
        [register, "finish", null, null, `${sandbox}/app`, "Dashboard with welcome message.", null],
        [navigate, "click", "link \"Billing documents\"", null, `${sandbox}/app`, "No 'Invoices' nav item; 'Billing documents' is the closest.", "Non-standard naming slowed me down."],
        [navigate, "finish", null, null, `${sandbox}/app/documents`, "Documents list page is open.", null],
        [invoice, "click", "button \"New document\"", null, `${sandbox}/app/documents`, "Create.", null],
        [invoice, "select", "select \"Client\"", "+ Add new client", `${sandbox}/app/documents/new`, "Add a client inline.", null],
        [invoice, "fill", "input \"Client name\"", "Acme Ltd", `${sandbox}/app/documents/new`, "Client name.", null],
        [invoice, "fill", "input \"Description\"", "Logo design", `${sandbox}/app/documents/new`, "Line item.", null],
        [invoice, "fill", "input \"Rate\"", "250", `${sandbox}/app/documents/new`, "Rate.", null],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Issue.", null],
        [invoice, "finish", null, null, `${sandbox}/app/documents/q-0001`, "Detail page shows QUO-0001 — it created a quote, not an invoice. Document type defaulted to Quote.", "The document type defaulted to 'Quote' and I didn't notice."],
        [pricing, "navigate", null, sandbox, sandbox, "Check the marketing site header for Pricing.", null],
        [pricing, "click", "link \"Features\"", null, sandbox, "No Pricing in header; trying Features.", "Pricing missing from the main navigation."],
        [pricing, "scroll", null, "down", `${sandbox}#features`, "Scan for pricing.", null],
        [pricing, "click", "link \"Plans\"", null, `${sandbox}#features`, "Footer has 'Plans'.", null],
        [pricing, "finish", null, null, `${sandbox}/plans`, "Plans and prices shown.", null],
      ],
      results: {
        [register.id]: ["completed", "Registered on first attempt."],
        [navigate.id]: ["completed", "Went straight to Billing documents."],
        [invoice.id]: ["failed", "Created QUO-0001 (a quote) because the type defaulted to Quote."],
        [pricing.id]: ["completed", "Found via footer after checking header and Features."],
      },
    },
    [priya.id]: {
      steps: [
        [register, "click", "link \"Start free trial\"", null, sandbox, "Sign up for the trial.", null],
        [register, "fill", "input \"Full name\"", "Priya Shah", `${sandbox}/signup`, "Name.", null],
        [register, "fill", "input \"Work email\"", "priya.demo@example.test", `${sandbox}/signup`, "Email.", null],
        [register, "fill", "input \"Password\"", "••••••••", `${sandbox}/signup`, "Password.", null],
        [register, "click", "checkbox \"I agree to the terms\"", null, `${sandbox}/signup`, "Terms.", null],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit.", null],
        [register, "fill", "input \"Password\"", "••••••••9", `${sandbox}/signup`, "'Invalid password' — guessing it needs a number.", "I had to guess the password rule."],
        [register, "click", "button \"Continue\"", null, `${sandbox}/signup`, "Submit again.", null],
        [register, "finish", null, null, `${sandbox}/app`, "Welcome page shown.", null],
        [navigate, "click", "button \"New\" (icon-only +)", null, `${sandbox}/app`, "Trying the floating + button to see what it does.", "The + icon has no label."],
        [navigate, "click", "link \"Billing documents\"", null, `${sandbox}/app/documents/new`, "Go to the list instead.", null],
        [navigate, "finish", null, null, `${sandbox}/app/documents`, "Documents list open.", null],
        [invoice, "click", "button \"New document\"", null, `${sandbox}/app/documents`, "New.", null],
        [invoice, "select", "select \"Document type\"", "Invoice", `${sandbox}/app/documents/new`, "Switch type to Invoice.", null],
        [invoice, "select", "select \"Client\"", "+ Add new client", `${sandbox}/app/documents/new`, "Add a client.", null],
        [invoice, "fill", "input \"Client name\"", "Sharma family", `${sandbox}/app/documents/new`, "Client.", null],
        [invoice, "fill", "input \"Description\"", "Tutoring (4 sessions)", `${sandbox}/app/documents/new`, "Line item.", null],
        [invoice, "fill", "input \"Rate\"", "80", `${sandbox}/app/documents/new`, "Rate.", null],
        [invoice, "fill", "input \"Due date\"", "2026-12-31", `${sandbox}/app/documents/new`, "Due date.", null],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Issue.", null],
        [invoice, "fill", "input \"Due date\"", "31.12.2026", `${sandbox}/app/documents/new`, "Error 'Invalid date' — trying the dd.mm.yyyy format from the placeholder.", "Date format wasn't obvious."],
        [invoice, "click", "button \"Issue\"", null, `${sandbox}/app/documents/new`, "Issue again.", null],
        [invoice, "finish", null, null, `${sandbox}/app/documents/i-0001`, "INV-0001 detail page shown.", null],
        [pricing, "navigate", null, sandbox, sandbox, "Back to homepage for pricing.", null],
        [pricing, "scroll", null, "down", sandbox, "Scroll.", null],
        [pricing, "click", "link \"Plans\"", null, sandbox, "Footer 'Plans'.", null],
        [pricing, "finish", null, null, `${sandbox}/plans`, "Starter is free (3 invoices/month).", null],
      ],
      results: {
        [register.id]: ["completed", "Registered on second attempt."],
        [navigate.id]: ["completed", "Reached documents list."],
        [invoice.id]: ["completed", "INV-0001 issued."],
        [pricing.id]: ["completed", "Plans page found via footer."],
      },
    },
  };

  const sessions: BrowserSessionRow[] = [];
  const actions: BrowserActionRow[] = [];
  let minute = 60;
  for (const persona of personas) {
    const sessionId = id();
    const script = scripts[persona.id];
    const stepsPerTask = new Map<string, number>();
    const startedAt = at(minute);
    for (const step of script.steps) {
      const [task, type, target, value, url, reasoning, confusion, outcome, error] = step;
      const idx = stepsPerTask.get(task.id) ?? 0;
      stepsPerTask.set(task.id, idx + 1);
      minute += 0.15;
      actions.push({
        id: id(),
        run_id: runId,
        session_id: sessionId,
        task_id: task.id,
        step_index: idx,
        action_type: type,
        target_element_id: target ? `e${(idx * 7) % 40}` : null,
        target_description: target,
        value,
        url_before: url,
        url_after: url,
        ai_reasoning: reasoning,
        ai_confusion: confusion,
        outcome: outcome ?? "success",
        error: error ?? null,
        duration_ms: 400 + ((idx * 137) % 900),
        screenshot_id: null,
        created_at: at(minute),
      });
    }
    sessions.push({
      id: sessionId,
      run_id: runId,
      synthetic_user_id: persona.id,
      status: "completed",
      current_task_id: null,
      current_step: 0,
      task_results: tasks.map((t) => ({
        task_id: t.id,
        status: script.results[t.id][0],
        steps: stepsPerTask.get(t.id) ?? 0,
        reason: script.results[t.id][1],
        verified_by: "demo",
        started_at: startedAt,
        finished_at: at(minute),
      })),
      pending_approval: null,
      last_screenshot_id: null,
      started_at: startedAt,
      finished_at: at(minute),
      error: null,
      created_at: startedAt,
    });
  }

  const completed = sessions.flatMap((s) => s.task_results).filter((t) => t.status === "completed").length;
  const total = sessions.length * tasks.length;
  await store.insert("test_runs", [
    {
      id: runId,
      project_id: projectId,
      scenario_id: scenarioId,
      status: "completed",
      mode: "demo",
      is_demo: true,
      model: null,
      started_at: at(60),
      finished_at: at(minute),
      error: null,
      metrics: {
        personas: sessions.length,
        tasks_total: total,
        tasks_completed: completed,
        tasks_failed: total - completed,
        success_rate: completed / total,
        total_actions: actions.length,
        duration_ms: Math.round((minute - 60) * 60_000),
      },
      report: {
        executive_summary:
          "DEMO DATA — illustrative only. In this sample, all three synthetic users registered, but two of three failed to create an invoice: one could not discover how to add a client, the other unknowingly created a quote because the document type defaults to 'Quote'. Pricing was only discoverable through a footer link labelled 'Plans'.",
        strengths: [
          "Registration form is short (4 fields).",
          "Inline 'Add new client' option works once discovered.",
        ],
        persona_comparison: [
          { synthetic_user_id: maya.id, summary: "Novice: blocked by the empty client dropdown; confused by 'Billing documents' naming." },
          { synthetic_user_id: daniel.id, summary: "Expert: fastest path, but created a quote instead of an invoice due to the default type." },
          { synthetic_user_id: priya.id, summary: "Explorer: completed every task, but needed retries for password and date format." },
        ],
        generated_by: "demo",
        generated_at: at(minute + 1),
      },
      analysis_status: "done",
      created_at: at(60),
    },
  ]);
  await store.insert("browser_sessions", sessions);
  await store.insert("browser_actions", actions);

  const find = (sessionPersona: SyntheticUserRow, task: TestTaskRow, pred: (a: BrowserActionRow) => boolean) => {
    const session = sessions.find((s) => s.synthetic_user_id === sessionPersona.id)!;
    return actions.filter((a) => a.session_id === session.id && a.task_id === task.id && pred(a)).map((a) => a.id);
  };

  const findings: [FindingRow, RecommendationRow][] = [];
  const addFinding = (
    f: Omit<FindingRow, "id" | "run_id" | "project_id" | "source" | "created_at">,
    rec: { title: string; description: string; effort: RecommendationRow["effort"] },
  ) => {
    const fid = id();
    findings.push([
      { ...f, id: fid, run_id: runId, project_id: projectId, source: "demo", created_at: at(minute + 1) },
      { ...rec, id: id(), finding_id: fid, run_id: runId, source: "demo", created_at: at(minute + 1) },
    ]);
  };

  addFinding(
    {
      title: "Document type defaults to 'Quote' when creating an invoice",
      severity: "critical",
      category: "confusing_element",
      description: "Users intending to create an invoice can end up issuing a quote without noticing.",
      evidence: {
        observed: "Daniel Okafor issued a document and the resulting detail page showed QUO-0001. No action changed the Document type select.",
        action_ids: find(daniel, invoice, () => true),
        screenshot_ids: [],
        synthetic_user_ids: [daniel.id],
        task_ids: [invoice.id],
      },
      ai_interpretation:
        "Experienced users scan forms and rely on defaults; a default that contradicts the entry point ('New document' from an invoice-centric product) leads to silent errors.",
    },
    { title: "Default to Invoice and make the type prominent", description: "Default the type to 'Invoice', show the type as a segmented control at the top of the form, and title the page 'New invoice'.", effort: "low" },
  );
  addFinding(
    {
      title: "No discoverable way to add a client from the invoice form",
      severity: "high",
      category: "task_failure",
      description: "A novice user was blocked because the client dropdown was empty and the inline 'Add new client' option was not noticed.",
      evidence: {
        observed: "Maya Lin clicked 'Issue' 3 times; each attempt returned 'Select a client'. Task ended as failed.",
        action_ids: find(maya, invoice, (a) => a.action_type === "click"),
        screenshot_ids: [],
        synthetic_user_ids: [maya.id],
        task_ids: [invoice.id],
      },
      ai_interpretation: "The add-client affordance is hidden inside the select; novice users do not open empty dropdowns expecting creation options.",
    },
    { title: "Show an explicit 'Add client' button next to the field", description: "When no clients exist, replace the select with an inline client form or a visible 'Add client' button.", effort: "low" },
  );
  addFinding(
    {
      title: "Pricing is only reachable via a footer link labelled 'Plans'",
      severity: "medium",
      category: "navigation",
      description: "All three users had to scroll to the footer; none found pricing in the header.",
      evidence: {
        observed: "3 of 3 users reached /plans via the footer link; Daniel first tried 'Features' in the header.",
        action_ids: [...find(maya, pricing, () => true), ...find(daniel, pricing, () => true)],
        screenshot_ids: [],
        synthetic_user_ids: [maya.id, daniel.id, priya.id],
        task_ids: [pricing.id],
      },
      ai_interpretation: "Users expect a 'Pricing' item in the primary navigation, especially price-sensitive and evaluating buyers.",
    },
    { title: "Add 'Pricing' to the header navigation", description: "Rename 'Plans' to 'Pricing' and add it to the top navigation and the signed-in app menu.", effort: "low" },
  );
  addFinding(
    {
      title: "Password requirements are not explained in the error message",
      severity: "medium",
      category: "error_handling",
      description: "Two users needed multiple submissions to satisfy hidden password rules.",
      evidence: {
        observed: "Maya submitted the signup form 3 times; Priya 2 times. The error text was 'Invalid password.'",
        action_ids: [...find(maya, register, (a) => a.action_type === "click"), ...find(priya, register, (a) => a.action_type === "click")],
        screenshot_ids: [],
        synthetic_user_ids: [maya.id, priya.id],
        task_ids: [register.id],
      },
      ai_interpretation: "Vague validation messages force trial-and-error, which is especially discouraging for novice users at the very first step.",
    },
    { title: "State password rules up front and in the error", description: "Show '8+ characters including a number' at normal size before typing, and repeat the unmet rule in the error.", effort: "low" },
  );
  addFinding(
    {
      title: "'Billing documents' label hides where invoices live",
      severity: "low",
      category: "content",
      description: "The sidebar has no 'Invoices' item; a novice visited two unrelated sections first.",
      evidence: {
        observed: "Maya visited Home and Settings before Billing documents (3 navigation clicks).",
        action_ids: find(maya, navigate, () => true),
        screenshot_ids: [],
        synthetic_user_ids: [maya.id, daniel.id],
        task_ids: [navigate.id],
      },
      ai_interpretation: "Internal terminology ('billing documents') doesn't match user vocabulary ('invoices').",
    },
    { title: "Rename to 'Invoices & quotes'", description: "Use the users' vocabulary in navigation labels.", effort: "low" },
  );

  await store.insert("findings", findings.map(([f]) => f));
  await store.insert("recommendations", findings.map(([, r]) => r));
}
