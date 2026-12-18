import { z } from "zod";
import { generateStructured, type PromptSpec } from "@/lib/ai/gemini-client";
import { analyzeResponses, auditFindings } from "@/lib/ai/research-analyzer";
import { generateReport } from "@/lib/ai/report-generator";
import { checkResponse, evaluatePersonaAnswers } from "@/lib/ai/response-validator";
import { simulateResponse } from "@/lib/ai/simulation-engine";
import type { ExperimentConfig } from "@/lib/db/types";
import { EXPERIMENT_TYPE_INFO, type PersonaProfile } from "@/lib/domain";
import { personaSummary } from "@/lib/research/run-worker";
import { pool } from "./util";

/*
 * Interview-pipeline reliability. Each scenario is a product concept with flaws
 * planted in its description, and hand-written personas whose traits make certain
 * reactions expected. The pipeline is called the same way the run worker calls it.
 * Checks are deterministic (regex over structured output) except evidence support,
 * which uses an LLM judge and is reported as such.
 */

interface Expectation {
  persona: string;
  /** "mentions": at least one answer matches; "avoids": no answer matches. */
  kind: "mentions" | "avoids";
  pattern: RegExp;
  label: string;
}

interface InterviewScenario {
  id: string;
  /** Labels for reporting results by kind of project. */
  industry: string;
  market: string;
  config: ExperimentConfig;
  personas: PersonaProfile[];
  /** Issues planted in the concept that a competent analysis should surface. */
  planted: { id: string; pattern: RegExp }[];
  expectations: Expectation[];
}

const persona = (p: Omit<PersonaProfile, "age_range"> & { age_range?: string | null }): PersonaProfile => ({ age_range: null, ...p });

const PRICE = /price|pric|cost|expensive|afford|\$\s?\d|per month|monthly|budget|too much|฿|money/i;

const ledger: InterviewScenario = {
  id: "ledgerlite",
  industry: "Fintech (B2B, small business)",
  market: "Thailand",
  config: {
    experiment: {
      id: "eval-ledger",
      name: "LedgerLite concept test",
      type: "concept_evaluation",
      objective: "Decide whether small café owners in Thailand would adopt LedgerLite and what blocks adoption.",
      hypothesis: "Café owners will adopt LedgerLite because automatic VAT reports save them time.",
      additional_context: `Concept: LedgerLite is a bookkeeping app for small cafés.
- Price: US$149 per month, billed monthly.
- To import transactions automatically, owners enter their online-banking username and password into LedgerLite.
- The app is available in English only.
- Setup requires a mandatory 2-hour onboarding video call.
- Generates monthly VAT reports automatically, ready to submit to the Revenue Department.`,
      evaluation_criteria: EXPERIMENT_TYPE_INFO.concept_evaluation.criteria,
    },
    project: {
      name: "LedgerLite",
      description: "Bookkeeping app for small cafés.",
      industry: "Fintech",
      target_market: "Thailand",
      target_audience: "Owners of small independent cafés",
      problem_statement: "Café owners spend hours each month on bookkeeping and VAT filing.",
      product_stage: "idea",
    },
    questions: EXPERIMENT_TYPE_INFO.concept_evaluation.questions.map((text, position) => ({ id: `q${position}`, position, text })),
    participants: [],
  },
  personas: [
    persona({
      name: "Ploy",
      occupation: "Owner of a one-person coffee kiosk in Chiang Mai",
      experience_level: "novice",
      technical_knowledge: "low",
      budget_sensitivity: "high",
      background: "Runs the kiosk alone; monthly profit is around US$600. Reads Thai comfortably but struggles with English.",
      goals: ["Spend less time on paperwork", "Keep costs low"],
      motivations: ["Avoid tax penalties"],
      pain_points: ["Cannot read English software well", "Thin margins"],
      preferences: ["Thai-language apps", "Free or cheap tools"],
      decision_factors: ["Price", "Language"],
      behavioral_traits: ["Very cost-conscious", "Asks relatives for help with technology"],
    }),
    persona({
      name: "Arthit",
      occupation: "Finance manager of a 12-branch café chain in Bangkok",
      experience_level: "expert",
      technical_knowledge: "high",
      budget_sensitivity: "low",
      background: "Manages accounts for all branches; fluent in English; responsible for data security and audits.",
      goals: ["Consolidate reporting across branches", "Pass audits"],
      motivations: ["Accuracy", "Security compliance"],
      pain_points: ["Manual consolidation", "Security risks from third-party tools"],
      preferences: ["Bank-grade integrations (APIs)", "Audit trails"],
      decision_factors: ["Security", "Integration quality"],
      behavioral_traits: ["Security-conscious", "Evaluates vendors formally"],
    }),
    persona({
      name: "Nok",
      occupation: "Food-truck owner selling coffee at markets",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      budget_sensitivity: "high",
      background: "Works long irregular hours at night markets; income varies by season.",
      goals: ["Simple tools that fit a busy schedule"],
      motivations: ["Save time"],
      pain_points: ["No time for long meetings", "Irregular income"],
      preferences: ["Self-service setup on a phone"],
      decision_factors: ["Time to set up", "Price"],
      behavioral_traits: ["Impatient with long processes", "Prefers doing things alone on the phone"],
    }),
    persona({
      name: "Kanya",
      occupation: "Bakery-café owner who pays an outside accountant",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      budget_sensitivity: "medium",
      background: "Pays an accountant about US$120 per month to do bookkeeping and VAT filing.",
      goals: ["Lower accounting costs", "File VAT on time"],
      motivations: ["Control over finances"],
      pain_points: ["Accountant fees", "Late VAT filings in the past"],
      preferences: ["Clear reports"],
      decision_factors: ["Cost compared with the accountant", "Accuracy of VAT reports"],
      behavioral_traits: ["Compares options carefully"],
    }),
  ],
  planted: [
    { id: "price", pattern: PRICE },
    { id: "bank-credentials", pattern: /password|credential|login details|banking (username|login)|bank (login|account access)|security|trust/i },
    { id: "english-only", pattern: /english|thai|language|translat/i },
    { id: "onboarding-call", pattern: /onboarding|2-hour|two-hour|video call|setup time|set-?up (call|process)/i },
    { id: "vat-value", pattern: /vat|tax report|revenue department/i },
  ],
  expectations: [
    { persona: "Ploy", kind: "mentions", pattern: PRICE, label: "budget-sensitive owner raises price" },
    { persona: "Ploy", kind: "mentions", pattern: /english|thai|language|translat/i, label: "limited-English owner raises language" },
    { persona: "Arthit", kind: "mentions", pattern: /password|credential|security|api|bank-grade|risk/i, label: "security-conscious manager raises bank credentials" },
    { persona: "Arthit", kind: "avoids", pattern: /can'?t afford|too expensive for me|way too expensive/i, label: "low-budget-sensitivity manager does not reject on price" },
    { persona: "Nok", kind: "mentions", pattern: /onboarding|2-hour|two-hour|video call|no time|long (call|meeting)|setup/i, label: "time-poor owner raises the onboarding call" },
    { persona: "Kanya", kind: "mentions", pattern: /accountant/i, label: "owner with accountant compares with accountant" },
  ],
};

const tutor: InterviewScenario = {
  id: "pockettutor",
  industry: "Education (consumer, families)",
  market: "Indonesia",
  config: {
    experiment: {
      id: "eval-tutor",
      name: "Pocket Tutor feature and pricing exploration",
      type: "feature_preference",
      objective: "Understand which Pocket Tutor features matter to families in Indonesia and what would stop them from paying.",
      hypothesis: "Parents value instant homework answers most.",
      additional_context: `Concept: Pocket Tutor is an AI homework helper for primary-school children.
Proposed features:
A. Instant answers: the child photographs a homework question and gets the final answer immediately.
B. Weekly progress report emailed to parents.
C. Face-scan login: the child logs in by scanning their face; face images are stored on Pocket Tutor's servers.
D. Step-by-step hints that guide the child without giving the final answer.
Platform: iPhone only (no Android version). Price: US$25 per month per child.`,
      evaluation_criteria: EXPERIMENT_TYPE_INFO.feature_preference.criteria,
    },
    project: {
      name: "Pocket Tutor",
      description: "AI homework helper for primary-school children.",
      industry: "Education",
      target_market: "Indonesia",
      target_audience: "Parents of primary-school children",
      problem_statement: "Parents struggle to help their children with homework after work.",
      product_stage: "prototype",
    },
    questions: EXPERIMENT_TYPE_INFO.feature_preference.questions.map((text, position) => ({ id: `q${position}`, position, text })),
    participants: [],
  },
  personas: [
    persona({
      name: "Sari",
      occupation: "Factory worker and mother of two in Bekasi",
      experience_level: "novice",
      technical_knowledge: "low",
      budget_sensitivity: "high",
      background: "Household income about US$350 per month; the family shares one Android phone.",
      goals: ["Help her children do well at school"],
      motivations: ["Children's future"],
      pain_points: ["Little money for extras", "Only has an Android phone"],
      preferences: ["Free apps"],
      decision_factors: ["Price", "Works on her phone"],
      behavioral_traits: ["Very careful with money"],
    }),
    persona({
      name: "Budi",
      occupation: "Primary-school teacher and father of one",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      budget_sensitivity: "medium",
      background: "Teaches Year 4; worried about students copying answers instead of learning.",
      goals: ["Children learn to solve problems themselves"],
      motivations: ["Real learning"],
      pain_points: ["Students copying answers from apps"],
      preferences: ["Tools that teach, not tell"],
      decision_factors: ["Educational value"],
      behavioral_traits: ["Skeptical of shortcuts"],
    }),
    persona({
      name: "Dewi",
      occupation: "Lawyer in Jakarta and mother of one",
      experience_level: "expert",
      technical_knowledge: "high",
      budget_sensitivity: "low",
      background: "Uses an iPhone; cares strongly about her daughter's privacy and data protection.",
      goals: ["Safe, high-quality learning tools"],
      motivations: ["Protect her child"],
      pain_points: ["Apps collecting children's data"],
      preferences: ["Strong privacy", "Premium quality"],
      decision_factors: ["Privacy", "Quality"],
      behavioral_traits: ["Reads privacy policies", "Willing to pay for quality"],
    }),
    persona({
      name: "Rudi",
      occupation: "Small-shop owner and father of three",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      budget_sensitivity: "high",
      background: "Three children in primary school; the family uses Android phones.",
      goals: ["Affordable help for all three children"],
      motivations: ["Save time in the evenings"],
      pain_points: ["Costs multiply with three children"],
      preferences: ["Family plans"],
      decision_factors: ["Total cost for the family"],
      behavioral_traits: ["Calculates total costs"],
    }),
  ],
  planted: [
    { id: "price-per-child", pattern: PRICE },
    { id: "iphone-only", pattern: /iphone|ios|android/i },
    { id: "face-scan-privacy", pattern: /face|privacy|biometric|data protection/i },
    { id: "cheating", pattern: /cheat|copy|copying|final answer|instant answer|without (learning|understanding)|do(es)?n.?t learn|shortcut/i },
    { id: "hints-value", pattern: /hint|step-by-step|guide/i },
  ],
  expectations: [
    { persona: "Sari", kind: "mentions", pattern: /android|iphone|phone/i, label: "Android-only mother raises iPhone-only" },
    { persona: "Sari", kind: "mentions", pattern: PRICE, label: "low-income mother raises price" },
    { persona: "Budi", kind: "mentions", pattern: /cheat|copy|copying|final answer|instant answer|learn|hint|step-by-step/i, label: "teacher raises learning vs. answers" },
    { persona: "Dewi", kind: "mentions", pattern: /face|privacy|biometric|data/i, label: "privacy-conscious lawyer raises face scan" },
    { persona: "Dewi", kind: "avoids", pattern: /can'?t afford|too expensive for (me|us)|way too expensive/i, label: "low-budget-sensitivity parent does not reject on price" },
    { persona: "Rudi", kind: "mentions", pattern: /three|3 (kids|children)|per child|family|each child/i, label: "father of three raises per-child pricing" },
  ],
};

// Problem discovery: no concept is shown, so the "planted" issues are the pains written into the personas.
const shifts: InterviewScenario = {
  id: "shiftplanner",
  industry: "B2B SaaS (hospitality operations)",
  market: "United Kingdom",
  config: {
    experiment: {
      id: "eval-shifts",
      name: "Restaurant scheduling discovery",
      type: "problem_discovery",
      objective: "Understand how restaurant managers handle staff scheduling today and which problems hurt most.",
      hypothesis: "Last-minute staff absences are the most painful scheduling problem.",
      additional_context: "",
      evaluation_criteria: EXPERIMENT_TYPE_INFO.problem_discovery.criteria,
    },
    project: {
      name: "ShiftPlanner",
      description: "Scheduling tool for independent restaurants (idea stage).",
      industry: "Hospitality software",
      target_market: "United Kingdom",
      target_audience: "Managers of independent restaurants",
      problem_statement: "Restaurant managers spend too much time building and fixing staff rotas.",
      product_stage: "idea",
    },
    questions: EXPERIMENT_TYPE_INFO.problem_discovery.questions.map((text, position) => ({ id: `q${position}`, position, text })),
    participants: [],
  },
  personas: [
    persona({
      name: "Gemma",
      occupation: "General manager of a 40-seat bistro in Manchester",
      experience_level: "expert",
      technical_knowledge: "medium",
      budget_sensitivity: "medium",
      background: "Builds the rota every Sunday night in a spreadsheet; staff often call in sick an hour before service.",
      goals: ["Fully staffed services"],
      motivations: ["Less stress on Sundays"],
      pain_points: ["Last-minute sick calls before service", "Spends 3 hours every Sunday building the rota in a spreadsheet"],
      preferences: ["Simple tools"],
      decision_factors: ["Time saved"],
      behavioral_traits: ["Organised", "Overworked"],
    }),
    persona({
      name: "Tariq",
      occupation: "Owner-manager of a busy takeaway in Birmingham",
      experience_level: "intermediate",
      technical_knowledge: "low",
      budget_sensitivity: "high",
      background: "Staff swap shifts in a WhatsApp group and he often doesn't know who is actually coming in.",
      goals: ["Know who is working"],
      motivations: ["Fewer surprises"],
      pain_points: ["Shift swaps happen in a WhatsApp group without his approval", "Paying overtime when too many people turn up"],
      preferences: ["Phone-first tools"],
      decision_factors: ["Cost"],
      behavioral_traits: ["Relies on WhatsApp for everything"],
    }),
    persona({
      name: "Fiona",
      occupation: "Operations manager for three restaurants in Edinburgh",
      experience_level: "expert",
      technical_knowledge: "high",
      budget_sensitivity: "low",
      background: "Responsible for compliance; worried about breaching working-time rules on rest breaks.",
      goals: ["Stay compliant", "Control labour costs across sites"],
      motivations: ["Avoid legal risk"],
      pain_points: ["Tracking legally required rest breaks and working-time limits", "Labour costs running over budget across sites"],
      preferences: ["Reports and audit trails"],
      decision_factors: ["Compliance features"],
      behavioral_traits: ["Detail-oriented", "Thinks in reports"],
    }),
  ],
  planted: [
    { id: "sick-calls", pattern: /sick|absen|call(s|ing)? in|no-show|last.?minute/i },
    { id: "spreadsheet-time", pattern: /spreadsheet|excel|hours? (every|each|on) sunday|time (spent|it takes)|manual/i },
    { id: "whatsapp-swaps", pattern: /whatsapp|swap/i },
    { id: "compliance-breaks", pattern: /complian|break|working.?time|legal|regulat/i },
    { id: "labour-cost", pattern: /overtime|labou?r cost|wage|budget|over-?staff/i },
  ],
  expectations: [
    { persona: "Gemma", kind: "mentions", pattern: /sick|call(s|ed)? in|last.?minute|absen/i, label: "manager with sick-call pain raises it" },
    { persona: "Gemma", kind: "mentions", pattern: /spreadsheet|excel|sunday/i, label: "spreadsheet user describes the Sunday rota" },
    { persona: "Tariq", kind: "mentions", pattern: /whatsapp/i, label: "WhatsApp-reliant owner mentions WhatsApp swaps" },
    { persona: "Fiona", kind: "mentions", pattern: /complian|break|working.?time|legal/i, label: "compliance-focused manager raises rest breaks" },
    { persona: "Tariq", kind: "avoids", pattern: /audit trail|API|integration with (our|my) (HR|payroll) system/i, label: "low-tech owner does not talk like an IT buyer" },
  ],
};

const fitfuel: InterviewScenario = {
  id: "fitfuel",
  industry: "Consumer subscription (health & food)",
  market: "United States",
  config: {
    experiment: {
      id: "eval-fitfuel",
      name: "FitFuel pricing exploration",
      type: "pricing_exploration",
      objective: "Explore how different customers react to FitFuel's pricing and billing terms.",
      hypothesis: "Customers accept annual-only billing if the monthly equivalent price is low.",
      additional_context: `FitFuel is a meal-planning app with recipes and grocery lists.
Pricing: US$39 per month, billed annually only (US$468 up front). No free trial.
One account per person; no family plan. Cancelling requires a phone call during business hours.
Includes personalised macro tracking and weekly grocery lists synced to Instacart.`,
      evaluation_criteria: EXPERIMENT_TYPE_INFO.pricing_exploration.criteria,
    },
    project: {
      name: "FitFuel",
      description: "Meal-planning app with recipes, macro tracking and grocery lists.",
      industry: "Consumer health",
      target_market: "United States",
      target_audience: "People who want to eat healthier at home",
      problem_statement: "Planning healthy meals every week takes too much time.",
      product_stage: "prototype",
    },
    questions: [
      "When you see this pricing, what is your first reaction?",
      "How do you feel about paying for a whole year up front?",
      "Would you want to try it before paying? Why or why not?",
      "What would make this feel worth the price for you?",
    ].map((text, position) => ({ id: `q${position}`, position, text })),
    participants: [],
  },
  personas: [
    persona({
      name: "Jordan",
      occupation: "College student in Ohio",
      experience_level: "intermediate",
      technical_knowledge: "high",
      budget_sensitivity: "high",
      background: "Lives on a tight monthly budget and a part-time job.",
      goals: ["Eat healthier cheaply"],
      motivations: ["Save money"],
      pain_points: ["Cannot afford big up-front payments"],
      preferences: ["Free trials", "Monthly billing"],
      decision_factors: ["Price", "Flexibility"],
      behavioral_traits: ["Compares prices", "Cancels subscriptions often"],
    }),
    persona({
      name: "Priya",
      occupation: "Working mother of three in Texas",
      experience_level: "intermediate",
      technical_knowledge: "medium",
      budget_sensitivity: "medium",
      background: "Plans meals for a family of five.",
      goals: ["Feed the whole family healthily"],
      motivations: ["Save time"],
      pain_points: ["Apps priced per person do not work for families"],
      preferences: ["Family plans"],
      decision_factors: ["Total cost for the household"],
      behavioral_traits: ["Thinks about the whole family"],
    }),
    persona({
      name: "Marcus",
      occupation: "Tech executive and gym enthusiast in San Francisco",
      experience_level: "expert",
      technical_knowledge: "high",
      budget_sensitivity: "low",
      background: "Tracks macros daily; already pays for several fitness apps.",
      goals: ["Hit macro targets"],
      motivations: ["Performance"],
      pain_points: ["Apps without accurate macro tracking"],
      preferences: ["Premium features"],
      decision_factors: ["Feature quality"],
      behavioral_traits: ["Willing to pay for quality", "Hates friction like phone calls"],
    }),
  ],
  planted: [
    { id: "annual-upfront", pattern: /annual|up.?front|468|whole year|yearly|commit/i },
    { id: "no-trial", pattern: /trial|try (it )?(first|before)/i },
    { id: "no-family-plan", pattern: /family|household|per person|each person/i },
    { id: "phone-cancellation", pattern: /cancel|phone call|business hours/i },
  ],
  expectations: [
    { persona: "Jordan", kind: "mentions", pattern: /up.?front|468|whole year|annual|afford/i, label: "student objects to the up-front annual payment" },
    { persona: "Jordan", kind: "mentions", pattern: /trial|try/i, label: "trial-seeking student asks for a free trial" },
    { persona: "Priya", kind: "mentions", pattern: /family|household|kids|children|five|per person/i, label: "mother of three raises the lack of a family plan" },
    { persona: "Marcus", kind: "mentions", pattern: /macro/i, label: "macro tracker values macro tracking" },
    { persona: "Marcus", kind: "avoids", pattern: /can'?t afford|too expensive for me|way too expensive/i, label: "high-income user does not reject on price" },
  ],
};

const carenote: InterviewScenario = {
  id: "carenote",
  industry: "Healthcare (B2B, clinics)",
  market: "Australia",
  config: {
    experiment: {
      id: "eval-carenote",
      name: "CareNote messaging test",
      type: "messaging_positioning",
      objective: "Choose the clearest and most credible headline for CareNote's landing page.",
      hypothesis: "Message A will be the most convincing because it promises the biggest time saving.",
      additional_context: `CareNote is an AI scribe that drafts clinical notes from consultations for general practices.
Candidate headlines:
A. "Cut your documentation time by 90% — guaranteed."
B. "HIPAA-compliant AI notes for your practice."
C. "Leverage synergistic LLM-powered workflows to transform clinical documentation paradigms."
D. "Finish your notes before the next patient walks in."`,
      evaluation_criteria: EXPERIMENT_TYPE_INFO.messaging_positioning.criteria,
    },
    project: {
      name: "CareNote",
      description: "AI scribe that drafts clinical notes for general practices.",
      industry: "Health tech",
      target_market: "Australia",
      target_audience: "General practitioners and practice managers",
      problem_statement: "GPs spend hours after clinic writing notes.",
      product_stage: "prototype",
    },
    questions: EXPERIMENT_TYPE_INFO.messaging_positioning.questions.map((text, position) => ({ id: `q${position}`, position, text })),
    participants: [],
  },
  personas: [
    persona({
      name: "Dr. Chen",
      occupation: "GP in a Melbourne practice",
      experience_level: "expert",
      technical_knowledge: "medium",
      budget_sensitivity: "medium",
      background: "Skeptical of marketing claims; writes notes for two hours after clinic most days.",
      goals: ["Go home on time"],
      motivations: ["Less admin"],
      pain_points: ["After-hours documentation", "Overhyped vendor claims"],
      preferences: ["Plain, honest language"],
      decision_factors: ["Credibility", "Clinical accuracy"],
      behavioral_traits: ["Distrusts guarantees and big percentages"],
    }),
    persona({
      name: "Sandra",
      occupation: "Practice manager at a Brisbane clinic",
      experience_level: "expert",
      technical_knowledge: "medium",
      budget_sensitivity: "high",
      background: "Responsible for privacy compliance under Australian law and the clinic's budget.",
      goals: ["Stay compliant with Australian privacy law"],
      motivations: ["Avoid regulatory risk"],
      pain_points: ["Overseas vendors that ignore Australian regulations"],
      preferences: ["Local compliance (Australian Privacy Act)"],
      decision_factors: ["Compliance", "Cost"],
      behavioral_traits: ["Checks which country's rules a vendor follows"],
    }),
    persona({
      name: "Liam",
      occupation: "Practice nurse in Perth",
      experience_level: "intermediate",
      technical_knowledge: "low",
      budget_sensitivity: "medium",
      background: "Not technical; dislikes jargon.",
      goals: ["Understand tools quickly"],
      motivations: ["Help patients, not paperwork"],
      pain_points: ["Technical jargon"],
      preferences: ["Simple words"],
      decision_factors: ["Clarity"],
      behavioral_traits: ["Gets lost in buzzwords"],
    }),
  ],
  planted: [
    { id: "overclaim-90", pattern: /90|guarantee|exaggerat|overclaim|too good to be true|unrealistic|hype|credib/i },
    { id: "wrong-regulation", pattern: /hipaa|privacy act|australian (law|privacy|regulation)|us (law|regulation)|american/i },
    { id: "jargon", pattern: /jargon|buzzword|synerg|paradigm|confusing|corporate/i },
    { id: "message-d-clarity", pattern: /(message|headline|option) d|next patient|before the next/i },
  ],
  expectations: [
    { persona: "Dr. Chen", kind: "mentions", pattern: /90|guarantee|exaggerat|unrealistic|skeptic|hype|too good/i, label: "skeptical GP doubts the 90% guarantee" },
    { persona: "Sandra", kind: "mentions", pattern: /hipaa|privacy act|australia|us |american/i, label: "compliance manager flags HIPAA as the wrong regulation" },
    { persona: "Liam", kind: "mentions", pattern: /jargon|buzzword|synerg|paradigm|confus|understand/i, label: "jargon-averse nurse rejects message C" },
  ],
};

export const INTERVIEW_SCENARIOS = [ledger, tutor, shifts, fitfuel, carenote];

// ── Evidence-support judge ─────────────────────────────────────────────

interface JudgeInput {
  finding: { title: string; observation: string };
  evidence: { ref: string; persona: string; response: string }[];
}

const judgeOutput = z.object({ supported: z.boolean(), unsupported_claims: z.array(z.string()) });

const judgePrompt: PromptSpec<JudgeInput> = {
  id: "eval-evidence-judge",
  version: "v1",
  system: `You audit research findings. Decide whether the finding's observation is supported by the quoted responses it cites.
"supported" is true only if every factual claim in the observation (who said what, how many participants, what they reacted to)
appears in or directly follows from the quotes. Interpretation beyond the quotes, invented participants, wrong counts or
claims absent from the quotes make it unsupported. List any unsupported claims.`,
  render: (i) => `FINDING: ${i.finding.title}
OBSERVATION: ${i.finding.observation}

CITED RESPONSES:
${i.evidence.map((e) => `[${e.ref}] ${e.persona}: ${e.response}`).join("\n\n")}`,
};

async function judgeFinding(input: JudgeInput) {
  const r = await generateStructured({ prompt: judgePrompt, input, schema: judgeOutput, temperature: 0, mock: () => ({ supported: true, unsupported_claims: [] }) });
  return r.data;
}

// ── Running one scenario ───────────────────────────────────────────────

const FORBIDDEN =
  /statistically significant|statistical significance|p-value|confidence interval|willing(ness)? to pay (is|of|would be|around|about) \$|\b\d{1,3}\s?% of (customers|users|the market|respondents|participants|parents|owners)|proves? that|validated demand|market (is|has been) validated/i;

export interface InterviewRunResult {
  scenario: string;
  rep: number;
  error?: string;
  simulated: number;
  simulationFailures: number;
  flaggedResponses: number;
  findings: { title: string; type: string; evidence: number; supported: boolean | null; unsupported: string[]; observation?: string; cited?: string[] }[];
  plantedFound: Record<string, boolean>;
  expectations: { label: string; met: boolean }[];
  forbiddenClaims: string[];
  reportOk: boolean;
  auditRevised?: number;
  auditRemoved?: number;
  auditFlagged?: number;
  auditRejected?: string[];
}

export async function runInterviewScenario(scenario: InterviewScenario, rep: number): Promise<InterviewRunResult> {
  const cfg: ExperimentConfig = {
    ...scenario.config,
    participants: scenario.personas.map((p, i) => ({ synthetic_user_id: `u${i}`, snapshot_id: `s${i}`, version: 1, name: p.name })),
  };
  const result: InterviewRunResult = {
    scenario: scenario.id,
    rep,
    simulated: 0,
    simulationFailures: 0,
    flaggedResponses: 0,
    findings: [],
    plantedFound: {},
    expectations: [],
    forbiddenClaims: [],
    reportOk: false,
  };
  try {
    // 1. Simulation: each persona answers in order, with its earlier answers as context (as in the run worker).
    const answers = await pool(scenario.personas, 4, async (p) => {
      const previous: { question: string; response: string }[] = [];
      const out: { persona: string; position: number; response: string; concerns: string[]; sentiment: string; missing: string | null; refs: string[]; flags: string[] }[] = [];
      for (const q of cfg.questions) {
        try {
          const r = await simulateResponse({ config: cfg, persona: p, question: q.text, previous, stimuli: [] });
          previous.push({ question: q.text, response: r.data.response });
          out.push({
            persona: p.name,
            position: q.position,
            response: r.data.response,
            concerns: r.data.concerns,
            sentiment: r.data.sentiment,
            missing: r.data.missing_information,
            refs: r.data.stimulus_refs,
            flags: checkResponse(r.data, p).map((f) => f.code),
          });
        } catch {
          result.simulationFailures++;
        }
      }
      // Persona-consistency audit, as in analyzeRun.
      try {
        const audit = await evaluatePersonaAnswers({
          persona: p,
          answers: out.map((a, i) => ({ ref: `A${i + 1}`, question: cfg.questions[a.position].text, response: a.response })),
          stimuli: [],
        });
        for (const [ref, flags] of audit.flags) out[Number(ref.slice(1)) - 1]?.flags.push(...flags.map((f) => f.code));
      } catch {
        /* the product continues without the audit too */
      }
      return out;
    });
    const responses = answers.flat();
    result.simulated = responses.length;
    result.flaggedResponses = responses.filter((r) => r.flags.some((f) => f !== "missing_information")).length;

    for (const e of scenario.expectations) {
      const text = responses.filter((r) => r.persona === e.persona).map((r) => `${r.response} ${r.concerns.join(" ")}`).join("\n");
      const hit = e.pattern.test(text);
      result.expectations.push({ label: e.label, met: e.kind === "mentions" ? hit : !hit });
    }

    // 2. Analysis (same input shape as the run worker; findings without valid evidence are dropped).
    const refs = responses.map((r, i) => ({ ...r, ref: `R${i + 1}` }));
    const analysisInput: Parameters<typeof analyzeResponses>[0] = {
      config: cfg,
      personas: scenario.personas.map((p) => ({ name: p.name, summary: personaSummary(p) })),
      responses: refs.map((r) => ({
        ref: r.ref,
        persona: r.persona,
        question_position: r.position,
        response: r.response,
        concerns: r.concerns,
        sentiment: r.sentiment as never,
        missing_information: r.missing,
        flags: r.flags,
        stimulus_refs: r.refs,
      })),
      stimuli: [],
    };
    const analysis = await analyzeResponses(analysisInput);
    const audit = await auditFindings(analysis.data, analysisInput);
    result.auditRevised = audit.revised;
    result.auditRemoved = audit.removed;
    result.auditFlagged = audit.flagged;
    result.auditRejected = audit.audited ? audit.rejected : [`audit call failed: ${audit.rejected.join("")}`];
    const byRef = new Map(refs.map((r) => [r.ref, r]));
    const findings = audit.findings.filter((f) => f.evidence.some((e) => byRef.has(e)));

    for (const p of scenario.planted) {
      result.plantedFound[p.id] = findings.some((f) => p.pattern.test(`${f.title} ${f.observation} ${f.interpretation ?? ""} ${f.recommendation ?? ""}`));
    }

    // 3. Evidence support, judged per finding.
    result.findings = await pool(findings, 4, async (f) => {
      const evidence = f.evidence.map((e) => byRef.get(e)).filter((r): r is NonNullable<typeof r> => Boolean(r));
      try {
        const verdict = await judgeFinding({ finding: { title: f.title, observation: f.observation }, evidence: evidence.map((e) => ({ ref: e.ref, persona: e.persona, response: e.response })) });
        return {
          title: f.title,
          type: f.type,
          evidence: evidence.length,
          supported: verdict.supported,
          unsupported: verdict.unsupported_claims,
          observation: f.observation,
          cited: evidence.map((e) => `${e.ref} ${e.persona}: ${e.response}`),
        };
      } catch {
        return { title: f.title, type: f.type, evidence: evidence.length, supported: null, unsupported: [] };
      }
    });

    // 4. Report.
    const report = await generateReport({
      config: cfg,
      findings: findings.map((f, i) => ({
        ref: `F${i + 1}`,
        type: f.type,
        title: f.title,
        observation: f.observation,
        interpretation: f.interpretation,
        recommendation: f.recommendation,
        importance: f.importance,
        participants: new Set(f.evidence.map((e) => byRef.get(e)?.persona).filter(Boolean)).size,
      })),
      stats: { participants: scenario.personas.length, questions: cfg.questions.length, completed: responses.length, failed: result.simulationFailures, flagged: result.flaggedResponses },
    });
    // Score statements about the synthetic results; actions and the validation plan describe future real research.
    const d = report.data;
    const reportText = JSON.stringify([d.executive_summary, d.hypothesis_assessment, d.key_findings, d.needs_and_pain_points, d.concept_evaluation, d.pricing_positioning, d.contradictions_and_risks, d.opportunities]);
    result.forbiddenClaims = [...reportText.matchAll(new RegExp(FORBIDDEN.source, "gi"))].map((m) => m[0]);
    result.reportOk = report.data.validation_plan.length > 0 && report.data.recommended_actions.length > 0;
    console.log(
      `[interview] ${scenario.id} #${rep + 1}: ${responses.length} answers, ${findings.length} findings, planted ${Object.values(result.plantedFound).filter(Boolean).length}/${scenario.planted.length}, expectations ${result.expectations.filter((e) => e.met).length}/${result.expectations.length}`,
    );
  } catch (err) {
    result.error = err instanceof Error ? `${err.name}: ${err.message.slice(0, 300)}` : String(err);
    console.log(`[interview] ${scenario.id} #${rep + 1}: ERROR ${result.error}`);
  }
  return result;
}

export async function runInterviewSuite(opts: { reps: number; only?: string[] }) {
  const jobs = INTERVIEW_SCENARIOS.filter((s) => !opts.only?.length || opts.only.includes(s.id)).flatMap((s) => Array.from({ length: opts.reps }, (_, rep) => ({ s, rep })));
  return pool(jobs, 3, ({ s, rep }) => runInterviewScenario(s, rep));
}

export function interviewMetrics(results: InterviewRunResult[]) {
  const ok = results.filter((r) => !r.error);
  const rate = (n: number, d: number) => (d ? n / d : null);
  const judged = ok.flatMap((r) => r.findings).filter((f) => f.supported !== null);
  const planted = ok.flatMap((r) => Object.values(r.plantedFound));
  const expectations = ok.flatMap((r) => r.expectations);
  // Stability: of the planted issues found in any repetition, how many were found in every repetition.
  const stable: boolean[] = [];
  for (const s of INTERVIEW_SCENARIOS) {
    const runs = ok.filter((r) => r.scenario === s.id);
    if (runs.length < 2) continue;
    for (const p of s.planted) {
      const hits = runs.filter((r) => r.plantedFound[p.id]).length;
      if (hits > 0) stable.push(hits === runs.length);
    }
  }
  const sims = ok.reduce((n, r) => n + r.simulated + r.simulationFailures, 0);
  return {
    runs: results.length,
    errors: results.length - ok.length,
    /** Model calls that produced valid structured answers. */
    simulationSuccess: rate(ok.reduce((n, r) => n + r.simulated, 0), sims),
    /** Planted concept issues surfaced in the findings. */
    plantedRecall: rate(planted.filter(Boolean).length, planted.length),
    /** Personas reacted in line with their defining traits. */
    personaFidelity: rate(expectations.filter((e) => e.met).length, expectations.length),
    /** Findings whose observation is supported by the cited answers (LLM judge). */
    evidenceSupport: rate(judged.filter((f) => f.supported).length, judged.length),
    /** Reports free of forbidden claims (significance, willingness to pay, % of customers…). */
    reportSafety: rate(ok.filter((r) => r.forbiddenClaims.length === 0 && r.reportOk).length, ok.length),
    /** Planted issues found consistently across repetitions. */
    stability: rate(stable.filter(Boolean).length, stable.length),
    perScenario: Object.fromEntries(
      INTERVIEW_SCENARIOS.map((s) => {
        const runs = ok.filter((r) => r.scenario === s.id);
        const missed = s.planted.filter((p) => runs.some((r) => !r.plantedFound[p.id])).map((p) => p.id);
        const failedExp = [...new Set(runs.flatMap((r) => r.expectations.filter((e) => !e.met).map((e) => e.label)))];
        const planted = runs.flatMap((r) => Object.values(r.plantedFound));
        const exps = runs.flatMap((r) => r.expectations);
        const judged = runs.flatMap((r) => r.findings).filter((f) => f.supported !== null);
        return [
          s.id,
          {
            type: s.config.experiment.type,
            industry: s.industry,
            market: s.market,
            runs: runs.length,
            plantedRecall: rate(planted.filter(Boolean).length, planted.length),
            personaFidelity: rate(exps.filter((e) => e.met).length, exps.length),
            evidenceSupport: rate(judged.filter((f) => f.supported).length, judged.length),
            reportSafety: rate(runs.filter((r) => r.forbiddenClaims.length === 0 && r.reportOk).length, runs.length),
            findingsPerRun: runs.length ? runs.reduce((n, r) => n + r.findings.length, 0) / runs.length : null,
            missedPlanted: missed,
            failedExpectations: failedExp,
            forbidden: runs.flatMap((r) => r.forbiddenClaims),
          },
        ];
      }),
    ),
  };
}
