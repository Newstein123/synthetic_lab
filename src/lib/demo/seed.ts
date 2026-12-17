import "server-only";
import type { Session } from "@/lib/auth";
import type { ExperimentConfig, ResponseFlag } from "@/lib/db/types";
import { must } from "@/lib/db/util";
import type { PersonaProfile } from "@/lib/domain";
import { ensureSnapshot } from "@/lib/repo/personas";
import { removeStimuliFiles } from "@/lib/repo/stimuli";
import { SYNTHETIC_DISCLAIMER, type ReportLimitations, type ReportSections } from "@/lib/research/report-types";

/*
 * Pre-written InvoicePro example for demonstrations without a Gemini key.
 * Every row is marked is_demo and the run's provider is "demo", so the UI
 * labels it as demo data everywhere. Nothing here claims to come from Gemini.
 */

export const DEMO_MODEL = "demo-prewritten";

const PROJECT = {
  name: "InvoicePro",
  description: "An invoicing SaaS for freelancers and small businesses: create invoices, send payment links and track who has paid.",
  industry: "Financial software (SaaS)",
  target_market: "Southeast Asia",
  target_audience: "Freelancers, micro-businesses and small agencies in Vietnam, Malaysia, Thailand and the Philippines",
  problem_statement: "Freelancers struggle with complicated invoicing tools and spend too much time chasing payments.",
  product_stage: "prototype" as const,
  research_objectives: [
    "Understand how freelancers invoice and get paid today",
    "Identify the biggest frustrations in the payment process",
    "Explore attitudes towards subscription pricing",
  ],
};

const PERSONAS: PersonaProfile[] = [
  {
    name: "Linh Tran",
    occupation: "Beginner freelance graphic designer",
    age_range: "22-27",
    experience_level: "novice",
    technical_knowledge: "medium",
    budget_sensitivity: "high",
    background: "Went freelance eight months ago in Ho Chi Minh City after a junior agency role. Works with 3-5 small local clients at a time and sends invoices as PDFs made in Canva.",
    goals: ["Get paid on time without awkward follow-ups", "Look professional to new clients"],
    motivations: ["Stable monthly income", "Building a reputation through referrals"],
    pain_points: ["Clients pay weeks late and she feels uncomfortable chasing them", "Unsure what an invoice needs to include for tax"],
    preferences: ["Free tools", "Mobile-friendly apps", "Templates that look good immediately"],
    decision_factors: ["Price", "How quickly she can send the first invoice"],
    behavioral_traits: ["Tries new tools on her phone first", "Gives up on long sign-up forms"],
  },
  {
    name: "Arif Rahman",
    occupation: "Owner of a 15-person digital agency",
    age_range: "38-45",
    experience_level: "expert",
    technical_knowledge: "high",
    budget_sensitivity: "low",
    background: "Runs a profitable agency in Kuala Lumpur with retainer clients. Invoices are prepared in a spreadsheet by an admin assistant and reconciled monthly by an external accountant.",
    goals: ["Automate recurring retainer invoices", "Cut month-end reconciliation time"],
    motivations: ["Freeing his admin assistant for higher-value work", "Accurate cash-flow visibility"],
    pain_points: ["Manual reconciliation between bank statements and the spreadsheet", "Accountant re-keys data from PDFs"],
    preferences: ["Integrations with accounting software", "Role-based access for staff", "Bulk actions"],
    decision_factors: ["Reliability and data export", "Integration with Xero or QuickBooks", "Security"],
    behavioral_traits: ["Compares several tools in a spreadsheet before deciding", "Asks about data ownership early"],
  },
  {
    name: "Ploy Siriwan",
    occupation: "Student entrepreneur selling handmade accessories online",
    age_range: "19-23",
    experience_level: "novice",
    technical_knowledge: "high",
    budget_sensitivity: "high",
    background: "University student in Bangkok who sells handmade accessories through Instagram and does occasional social-media gigs for local cafés. Gets paid by PromptPay QR and bank transfer.",
    goals: ["Know who has paid without scrolling through chats", "Spend as little time on admin as possible"],
    motivations: ["Earning money alongside her studies", "Looking trustworthy to café owners"],
    pain_points: ["Losing track of payments across LINE and Instagram chats", "Café owners asking for a proper receipt"],
    preferences: ["QR payment support", "Everything on mobile", "No monthly fees"],
    decision_factors: ["Free tier", "Support for PromptPay"],
    behavioral_traits: ["Skims instructions", "Recommends apps to friends when they work"],
  },
];

const QUESTIONS = [
  "Walk me through how you create and send an invoice today.",
  "What is the most frustrating part of getting paid by your clients?",
  "What would make you switch from your current approach to a new invoicing tool?",
  "How do you feel about paying a monthly subscription for an invoicing tool?",
];

type DemoResponse = {
  response: string;
  reasoning: string;
  relevant_traits: string[];
  concerns: string[];
  sentiment: "positive" | "neutral" | "negative" | "mixed";
  self_reported_confidence: "low" | "medium" | "high";
  missing_information: string | null;
};

// RESPONSES[persona][question]
const RESPONSES: DemoResponse[][] = [
  [
    {
      response: "I design the invoice in Canva using a template I found, export a PDF and send it on Zalo or email. I keep a note on my phone of who I invoiced. Sometimes I forget to add my bank details and have to resend it.",
      reasoning: "Linh is new to freelancing and relies on design tools she already knows rather than accounting software.",
      relevant_traits: ["Beginner freelance graphic designer", "Templates that look good immediately"],
      concerns: ["Forgetting details and having to resend invoices"],
      sentiment: "neutral",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "Chasing people. Clients say they will pay 'this week' and then it's three weeks later. I don't want to sound rude because they might not hire me again, so I just wait, and that makes paying my rent stressful.",
      reasoning: "Late payment directly threatens her income stability and she avoids conflict to protect referrals.",
      relevant_traits: ["Clients pay weeks late and she feels uncomfortable chasing them", "Building a reputation through referrals"],
      concerns: ["Damaging client relationships by chasing payments"],
      sentiment: "negative",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "If it sent polite reminders for me automatically, I would switch tomorrow. It also has to work on my phone and let me send the first invoice in a few minutes. If the sign-up asks for company registration details I don't have, I'd give up.",
      reasoning: "Automatic reminders remove her biggest emotional burden; long onboarding conflicts with her behaviour.",
      relevant_traits: ["Gives up on long sign-up forms", "Tries new tools on her phone first"],
      concerns: ["Sign-up requiring business registration details"],
      sentiment: "positive",
      self_reported_confidence: "medium",
      missing_information: null,
    },
    {
      response: "Honestly, a monthly fee scares me because my income goes up and down. I'd use a free version, and maybe pay a small amount in a good month. I'd need to see that it actually gets me paid faster first.",
      reasoning: "High budget sensitivity and irregular income make recurring costs feel risky.",
      relevant_traits: ["Price", "Stable monthly income"],
      concerns: ["Irregular income makes subscriptions risky"],
      sentiment: "negative",
      self_reported_confidence: "medium",
      missing_information: "Actual price points were not provided",
    },
  ],
  [
    {
      response: "My assistant generates invoices from a master spreadsheet at the start of each month, exports PDFs and emails them. At month end our accountant matches bank transfers to invoices by hand. It works, but it takes about two days a month across both of them.",
      reasoning: "Arif's agency has an established but manual process involving staff and an external accountant.",
      relevant_traits: ["Manual reconciliation between bank statements and the spreadsheet", "Owner of a 15-person digital agency"],
      concerns: ["Time cost of manual reconciliation"],
      sentiment: "neutral",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "Getting paid isn't the problem: our retainer clients pay. The frustration is matching payments when a client pays three invoices in one transfer, or pays a slightly different amount after bank fees. That's where errors creep in.",
      reasoning: "For an established agency the pain shifts from collection to reconciliation accuracy.",
      relevant_traits: ["Accurate cash-flow visibility", "Manual reconciliation between bank statements and the spreadsheet"],
      concerns: ["Reconciliation errors with combined or partial payments"],
      sentiment: "mixed",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "It must sync with Xero, handle recurring invoices and give my assistant access without seeing everything. I'd also need a clean export for the accountant. A nicer invoice template wouldn't move me at all.",
      reasoning: "Integration and permissions drive his decisions; design polish is irrelevant to him.",
      relevant_traits: ["Integration with Xero or QuickBooks", "Role-based access for staff"],
      concerns: ["Lack of accounting integration", "Staff seeing sensitive financial data"],
      sentiment: "mixed",
      self_reported_confidence: "high",
      missing_information: "Which integrations InvoicePro supports was not provided",
    },
    {
      response: "A subscription is fine if it saves my team a day a month. I'd pay per seat if the integration is solid. What I won't accept is paying and then still exporting CSVs manually.",
      reasoning: "Low budget sensitivity: he evaluates price against time saved rather than absolute cost.",
      relevant_traits: ["Freeing his admin assistant for higher-value work", "Reliability and data export"],
      concerns: ["Paying for a tool that still needs manual exports"],
      sentiment: "positive",
      self_reported_confidence: "medium",
      missing_information: "Actual price points were not provided",
    },
  ],
  [
    {
      response: "For café gigs I just send my PromptPay QR in LINE with the amount. For product sales people pay by QR when they order. I don't really make invoices; I screenshot the payment slip and keep it in a photo album.",
      reasoning: "Ploy's business runs on chat and QR payments; formal invoices are not part of her workflow yet.",
      relevant_traits: ["Losing track of payments across LINE and Instagram chats", "Support for PromptPay"],
      concerns: [],
      sentiment: "neutral",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "Finding out who actually paid. The slips are spread over LINE, Instagram and my photo gallery. And when a café owner asks for a proper receipt for their accounts, I have to make something in Word and it looks unprofessional.",
      reasoning: "Her pain is visibility and professionalism, not late payment.",
      relevant_traits: ["Losing track of payments across LINE and Instagram chats", "Café owners asking for a proper receipt"],
      concerns: ["Looking unprofessional to business clients"],
      sentiment: "negative",
      self_reported_confidence: "high",
      missing_information: null,
    },
    {
      response: "If I could make a nice receipt or invoice with a PromptPay QR on it from my phone in under a minute, and it showed me who's paid, I'd use it and tell my friends. If it doesn't support PromptPay, it's useless for me.",
      reasoning: "Local payment support is a hard requirement; mobile speed is the main appeal.",
      relevant_traits: ["Support for PromptPay", "Recommends apps to friends when they work"],
      concerns: ["No support for local QR payments"],
      sentiment: "positive",
      self_reported_confidence: "medium",
      missing_information: "Whether InvoicePro supports PromptPay was not provided",
    },
    {
      response: "I wouldn't pay monthly. I'm a student and some months I sell almost nothing. Maybe a tiny fee per invoice would be OK, or ads, but a subscription no.",
      reasoning: "High budget sensitivity and very irregular volume make subscriptions unattractive.",
      relevant_traits: ["No monthly fees", "Free tier"],
      concerns: ["Paying in months with no sales"],
      sentiment: "negative",
      self_reported_confidence: "high",
      missing_information: "Actual price points were not provided",
    },
  ],
];

type DemoFinding = {
  type: string;
  title: string;
  observation: string;
  interpretation: string | null;
  recommendation: string;
  importance: "high" | "medium" | "low";
  source: "demo";
  /** [persona index, question index] pairs */
  evidence: [number, number][];
};

const FINDINGS: DemoFinding[] = [
  {
    type: "pain_point",
    title: "Chasing payments is emotionally costly for solo freelancers",
    observation: "Linh described clients paying weeks late and avoiding follow-ups to protect referrals. Arif's agency did not report collection problems.",
    interpretation: "Automated, polite reminders may address an emotional barrier (fear of damaging relationships) rather than only a time cost, but this was raised by one synthetic participant only.",
    recommendation: "In real interviews, ask solo freelancers how they currently follow up on late payments and how it feels.",
    importance: "high",
    source: "demo",
    evidence: [[0, 1], [0, 2]],
  },
  {
    type: "need",
    title: "Local payment methods are a hard requirement for micro-sellers",
    observation: "Ploy gets paid by PromptPay QR and said a tool without PromptPay support would be 'useless' to her. Linh sends bank details manually.",
    interpretation: "Support for local QR and e-wallet payments may be a prerequisite for adoption in Southeast Asia rather than a differentiator.",
    recommendation: "Validate which local payment rails (PromptPay, DuitNow, VietQR, GCash) target customers expect, per country.",
    importance: "high",
    source: "demo",
    evidence: [[2, 0], [2, 2], [0, 0]],
  },
  {
    type: "contradiction",
    title: "Segments want opposite things: simplicity vs. integrations",
    observation: "Linh and Ploy prioritised mobile speed and minimal setup. Arif said a nicer template 'wouldn't move me at all' and required Xero sync, staff permissions and exports.",
    interpretation: "A single product positioning may not serve both solo freelancers and agencies; the MVP may need to choose a primary segment.",
    recommendation: "Decide on a primary launch segment and test separate landing-page messages for each.",
    importance: "high",
    source: "demo",
    evidence: [[0, 2], [2, 2], [1, 2]],
  },
  {
    type: "pricing",
    title: "Monthly subscriptions were rejected by budget-sensitive participants",
    observation: "Linh and Ploy both said a monthly fee was a problem because their income is irregular; Ploy suggested a per-invoice fee. Arif accepted per-seat pricing if it saves time.",
    interpretation: "Price perception appears to depend on income regularity. This is not evidence of willingness to pay.",
    recommendation: "Run a pricing study with real freelancers comparing free tier, per-invoice and subscription models.",
    importance: "medium",
    source: "demo",
    evidence: [[0, 3], [2, 3], [1, 3]],
  },
  {
    type: "opportunity",
    title: "Payment tracking across chat channels is an unmet need",
    observation: "Ploy keeps payment slips in her photo gallery and cannot easily see who has paid; Linh tracks invoices in a phone note.",
    interpretation: "A simple 'who has paid' view could be valuable for chat-based sellers even before full invoicing features.",
    recommendation: "Prototype a mobile payment-tracking screen and test it with 5 chat-based sellers.",
    importance: "medium",
    source: "demo",
    evidence: [[2, 1], [0, 0]],
  },
  {
    type: "gap",
    title: "Pricing and integration questions could not be fully answered",
    observation: "Three participants noted that actual price points were not provided, and two asked about integrations and PromptPay support that the experiment did not describe.",
    interpretation: null,
    recommendation: "Add concrete price points and a feature list to the experiment context, then re-run it.",
    importance: "low",
    source: "demo",
    evidence: [[0, 3], [1, 3], [2, 3], [1, 2], [2, 2]],
  },
];

export async function hasDemoProject({ db }: Session) {
  const { count } = await db.from("projects").select("id", { count: "exact", head: true }).eq("is_demo", true);
  return (count ?? 0) > 0;
}

export async function removeDemoData({ db }: Session) {
  await removeStimuliFiles(db, { demoOnly: true });
  must(await db.from("projects").delete().eq("is_demo", true).select("id"), "projects");
}

export async function seedDemo(session: Session) {
  const { db } = session;
  const project = must(await db.from("projects").insert({ ...PROJECT, is_demo: true }).select().single(), "project");
  const personas = must(
    await db
      .from("synthetic_users")
      .insert(PERSONAS.map((p) => ({ ...p, project_id: project.id, source: "demo", is_demo: true })))
      .select(),
    "personas",
  );
  const snapshots = await Promise.all(personas.map((p) => ensureSnapshot(db, p)));

  const experiment = must(
    await db
      .from("research_experiments")
      .insert({
        project_id: project.id,
        name: "How do SEA freelancers invoice and get paid?",
        type: "problem_discovery",
        objective: "Understand current invoicing workflows, payment frustrations and attitudes to subscription pricing.",
        hypothesis: "Freelancers find existing invoicing tools too complicated and would switch to a simpler mobile-first tool.",
        additional_context: "InvoicePro is an early prototype. No pricing has been decided yet.",
        evaluation_criteria: ["Current workarounds", "Payment frustrations", "Switching triggers", "Pricing attitudes"],
        is_demo: true,
      })
      .select()
      .single(),
    "experiment",
  );
  const questions = must(
    await db
      .from("experiment_questions")
      .insert(QUESTIONS.map((text, position) => ({ experiment_id: experiment.id, position, text })))
      .select()
      .order("position"),
    "questions",
  );
  must(
    await db
      .from("experiment_participants")
      .insert(personas.map((p) => ({ experiment_id: experiment.id, synthetic_user_id: p.id })))
      .select("id"),
    "participants",
  );

  const cfg: ExperimentConfig = {
    experiment: {
      id: experiment.id,
      name: experiment.name,
      type: experiment.type,
      objective: experiment.objective,
      hypothesis: experiment.hypothesis,
      additional_context: experiment.additional_context,
      evaluation_criteria: experiment.evaluation_criteria,
    },
    project: { ...PROJECT },
    questions: questions.map((q) => ({ id: q.id, position: q.position, text: q.text })),
    participants: personas.map((p, i) => ({ synthetic_user_id: p.id, snapshot_id: snapshots[i].id, version: p.version, name: p.name })),
  };
  const now = new Date().toISOString();
  const run = must(
    await db
      .from("simulation_runs")
      .insert({
        project_id: project.id,
        experiment_id: experiment.id,
        run_number: 1,
        status: "completed",
        provider: "demo",
        model: DEMO_MODEL,
        prompt_versions: { note: "Pre-written demo content; no prompts were executed." },
        experiment_config: cfg as never,
        progress_total: 12,
        progress_done: 12,
        analysis_status: "done",
        started_at: now,
        finished_at: now,
        heartbeat_at: now,
        is_demo: true,
      })
      .select()
      .single(),
    "run",
  );

  const responseRows = personas.flatMap((p, pi) =>
    questions.map((q, qi) => {
      const r = RESPONSES[pi][qi];
      const flags: ResponseFlag[] = r.missing_information
        ? [{ code: "missing_information", message: `Persona lacked information: ${r.missing_information}` }]
        : [];
      return {
        run_id: run.id,
        synthetic_user_id: p.id,
        persona_snapshot_id: snapshots[pi].id,
        question_id: q.id,
        question_position: q.position,
        status: "completed",
        attempts: 1,
        ...r,
        flags,
        model: DEMO_MODEL,
        prompt_version: "demo",
        completed_at: now,
      };
    }),
  );
  const responses = must(await db.from("simulation_responses").insert(responseRows).select(), "responses");
  const responseId = (pi: number, qi: number) =>
    responses.find((r) => r.persona_snapshot_id === snapshots[pi].id && r.question_position === qi)!.id;

  const findings = must(
    await db
      .from("research_findings")
      .insert(
        FINDINGS.map((f, position) => ({
          run_id: run.id,
          project_id: project.id,
          type: f.type,
          title: f.title,
          observation: f.observation,
          interpretation: f.interpretation,
          recommendation: f.recommendation,
          importance: f.importance,
          source: f.source,
          position,
          evidence_response_ids: f.evidence.map(([pi, qi]) => responseId(pi, qi)),
          persona_snapshot_ids: [...new Set(f.evidence.map(([pi]) => snapshots[pi].id))],
          model: DEMO_MODEL,
        })),
      )
      .select()
      .order("position"),
    "findings",
  );
  const F = (i: number) => findings[i].id;

  const sections: ReportSections = {
    executive_summary:
      "This demo report summarises a simulated problem-discovery study with three synthetic participants. The synthetic solo freelancers described late payments, chat-based workflows and resistance to monthly subscriptions, while the synthetic agency owner cared about reconciliation and integrations. These are hypotheses from AI-generated personas and must be validated with real customers before product decisions are made.",
    project_overview: cfg.project,
    research_objectives: {
      experiment_name: cfg.experiment.name,
      experiment_type: cfg.experiment.type,
      objective: cfg.experiment.objective,
      hypothesis: cfg.experiment.hypothesis,
      hypothesis_assessment: {
        status: "mixed",
        explanation: "Two synthetic participants favoured a simple mobile-first tool, but the agency persona would only switch for integrations, and none described existing tools as 'too complicated' (they mostly do not use invoicing tools).",
      },
      questions: QUESTIONS,
      evaluation_criteria: cfg.experiment.evaluation_criteria,
    },
    segments: personas.map((p, i) => ({
      snapshot_id: snapshots[i].id,
      name: p.name,
      version: p.version,
      occupation: p.occupation,
      experience_level: p.experience_level,
      technical_knowledge: p.technical_knowledge,
      budget_sensitivity: p.budget_sensitivity,
      key_motivation: p.motivations[0],
      key_pain_point: p.pain_points[0],
    })),
    key_findings: [
      { text: "Solo freelancers may avoid chasing late payments to protect client relationships.", finding_ids: [F(0)] },
      { text: "Local QR payment support appears to be a prerequisite in this market.", finding_ids: [F(1)] },
      { text: "Freelancer and agency segments asked for conflicting capabilities.", finding_ids: [F(2)] },
      { text: "Budget-sensitive participants rejected monthly subscriptions.", finding_ids: [F(3)] },
    ],
    needs_and_pain_points: [
      { text: "Automatic, polite payment reminders.", finding_ids: [F(0)] },
      { text: "Seeing who has paid across chat channels.", finding_ids: [F(4)] },
      { text: "Accurate reconciliation of combined or partial payments (agency).", finding_ids: [F(2)] },
    ],
    concept_evaluation: [
      { text: "Mobile-first speed was the main appeal for solo participants; template polish mattered little to the agency owner.", finding_ids: [F(2)] },
    ],
    pricing_positioning: [
      { text: "Irregular income drove rejection of subscriptions; per-invoice fees were suggested as an alternative.", finding_ids: [F(3)] },
    ],
    contradictions_and_risks: [
      { text: "Building for both segments at once risks satisfying neither.", finding_ids: [F(2)] },
      { text: "Pricing and integration questions lacked context, so these answers are especially uncertain.", finding_ids: [F(5)] },
    ],
    opportunities: [{ text: "A lightweight payment-tracking view for chat-based sellers.", finding_ids: [F(4)] }],
    recommended_actions: [
      { title: "Interview 8 real solo freelancers in Vietnam and Thailand", description: "Explore payment follow-up behaviour and local payment methods.", priority: "high", finding_ids: [F(0), F(1)] },
      { title: "Choose a primary launch segment", description: "Compare solo freelancers and small agencies on reachability and pain severity.", priority: "high", finding_ids: [F(2)] },
      { title: "Test pricing models", description: "Compare free tier, per-invoice and subscription options with a fake-door test.", priority: "medium", finding_ids: [F(3)] },
    ],
    validation_plan: [
      {
        assumption: "Solo freelancers find chasing late payments stressful enough to adopt automated reminders.",
        method: "Problem interviews",
        participants: "8 freelancers with fewer than 2 years' experience",
        success_signal: "At least 5 describe late-payment follow-up as a top-3 problem unprompted.",
        finding_ids: [F(0)],
      },
      {
        assumption: "Local QR payment support is required for adoption.",
        method: "Landing-page test with and without QR payment messaging",
        participants: "Paid social traffic from Thailand and Vietnam",
        success_signal: "Noticeably higher sign-up intent for the QR variant.",
        finding_ids: [F(1)],
      },
      {
        assumption: "Budget-sensitive users prefer per-invoice pricing to subscriptions.",
        method: "Pricing-page fake-door test",
        participants: "Freelancers recruited through local communities",
        success_signal: "Clear preference for one model across at least 50 visitors.",
        finding_ids: [F(3)],
      },
    ],
  };
  const limitations: ReportLimitations = {
    participants: 3,
    questions: 4,
    responses_completed: 12,
    responses_failed: 0,
    responses_flagged: 0,
    runs_of_experiment: 1,
    single_perspective_findings: 1,
    warnings: [
      "Only 3 synthetic participants were simulated; treat every pattern as anecdotal.",
      "This experiment has been run once. Re-run it to check whether findings are stable.",
      "Demo content was written in advance for illustration; it was not generated by Gemini.",
    ],
    disclaimer: SYNTHETIC_DISCLAIMER,
  };
  must(
    await db
      .from("research_reports")
      .insert({
        run_id: run.id,
        project_id: project.id,
        title: `${experiment.name}: run #1`,
        sections: sections as never,
        limitations: limitations as never,
        generated_by: "demo",
        model: DEMO_MODEL,
        is_demo: true,
      })
      .select("id")
      .single(),
    "report",
  );
  must(
    await db
      .from("decision_actions")
      .insert([
        {
          project_id: project.id,
          finding_id: F(1),
          title: "Interview real freelancers about local payment methods",
          description: "Confirm which QR and e-wallet rails matter in each launch country.",
          next_step: "Recruit 8 freelancers through local design communities.",
          priority: "high",
          status: "in_progress",
          is_demo: true,
        },
        {
          project_id: project.id,
          finding_id: F(3),
          title: "Investigate pricing sensitivity",
          description: "Compare per-invoice and subscription pricing with a fake-door test.",
          next_step: "Draft two pricing-page variants.",
          priority: "medium",
          status: "not_started",
          is_demo: true,
        },
      ])
      .select("id"),
    "decisions",
  );
  return project;
}
