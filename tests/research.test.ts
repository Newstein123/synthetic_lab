import { describe, expect, it } from "vitest";
import { evidenceProblem, keepGroundedFindings, quoteAppears } from "@/lib/ai/research-analyzer";
import { reportRefProblem, type ReportOutput } from "@/lib/ai/report-generator";
import { checkResponse } from "@/lib/ai/response-validator";
import type { ExperimentConfig } from "@/lib/db/types";
import { EXPERIMENT_TYPES, offeredExperimentTypes, profileChanged, type PersonaProfile } from "@/lib/domain";
import { compareRuns } from "@/lib/research/compare";
import { diversityProblem, findRepetitiveResponses, findSimilarPersonas } from "@/lib/research/diversity";
import { ruleFindings, usabilityFindings, type RuleResponse } from "@/lib/research/rules";

const base: PersonaProfile = {
  name: "Linh",
  occupation: "Freelance designer",
  age_range: null,
  experience_level: "novice",
  technical_knowledge: "medium",
  budget_sensitivity: "high",
  background: "New freelancer in Ho Chi Minh City.",
  goals: ["Get paid on time"],
  motivations: ["Stable monthly income", "Referrals from happy clients"],
  pain_points: ["Clients pay weeks late", "Chasing payments feels awkward"],
  preferences: ["Free tools", "Mobile apps"],
  decision_factors: ["Price", "Speed of setup"],
  behavioral_traits: ["Gives up on long forms"],
};
const different: PersonaProfile = {
  ...base,
  name: "Arif",
  occupation: "Agency owner",
  experience_level: "expert",
  technical_knowledge: "high",
  budget_sensitivity: "low",
  motivations: ["Free up admin staff time", "Accurate cash-flow reporting"],
  pain_points: ["Manual bank reconciliation", "Accountant re-keys PDF data"],
  preferences: ["Xero integration", "Role-based permissions"],
  decision_factors: ["Reliability", "Data export"],
  behavioral_traits: ["Compares vendors in spreadsheets"],
};

describe("persona diversity", () => {
  it("flags personas that differ only by name and occupation", () => {
    const clone = { ...base, name: "Linh 2", occupation: "Illustrator" };
    expect(findSimilarPersonas([base, clone])).toHaveLength(1);
    expect(diversityProblem([base, clone])).toMatch(/meaningfully different/);
  });

  it("accepts personas with different motivations and constraints", () => {
    expect(findSimilarPersonas([base, different])).toEqual([]);
    expect(diversityProblem([base, different])).toBeNull();
  });

  it("requires unique names", () => {
    expect(diversityProblem([base, { ...different, name: "linh" }])).toMatch(/unique/);
  });

  it("detects near-identical answers to the same question only", () => {
    const text = "I invoice clients with a spreadsheet template and chase payments over chat every month";
    const groups = findRepetitiveResponses([
      { id: "a", questionKey: "0", text },
      { id: "b", questionKey: "0", text: `${text} too` },
      { id: "c", questionKey: "1", text },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].responseIds).toEqual(["a", "b"]);
  });
});

describe("persona versioning", () => {
  it("treats any profile field change as a new version", () => {
    expect(profileChanged(base, { ...base })).toBe(false);
    expect(profileChanged(base, { ...base, goals: [...base.goals, "Look professional"] })).toBe(true);
    expect(profileChanged(base, { ...base, budget_sensitivity: "low" })).toBe(true);
  });
});

describe("response validator", () => {
  const output = {
    response: "I would only switch if it sends payment reminders for me and has a free plan.",
    reasoning: "Late payments hurt my income.",
    relevant_traits: ["Clients pay weeks late"],
    concerns: [],
    sentiment: "positive" as const,
    self_reported_confidence: "medium" as const,
    missing_information: null,
    stimulus_refs: [],
  };

  it("accepts grounded traits", () => {
    expect(checkResponse(output, base)).toEqual([]);
  });

  it("flags traits that are not in the profile", () => {
    const flags = checkResponse({ ...output, relevant_traits: ["Owns three restaurants"] }, base);
    expect(flags.map((f) => f.code)).toContain("ungrounded_traits");
  });

  it("records missing information as a flag", () => {
    const flags = checkResponse({ ...output, missing_information: "No price was given" }, base);
    expect(flags.map((f) => f.code)).toContain("missing_information");
  });
});

const cfg: ExperimentConfig = {
  experiment: { id: "e", name: "E", type: "pricing_exploration", objective: "", hypothesis: "", additional_context: "", evaluation_criteria: [] },
  project: { name: "P", description: "", industry: "", target_market: "", target_audience: "", problem_statement: "", product_stage: "idea" },
  questions: [
    { id: "q0", position: 0, text: "How do you invoice?" },
    { id: "q1", position: 1, text: "What would you pay?" },
  ],
  participants: [],
};
const TEXTS: Record<string, string> = {
  a: "I make invoices in Canva and send them over Zalo when the project ends.",
  b: "Our assistant exports retainer invoices from a spreadsheet every month.",
  c: "Honestly I rarely invoice; customers scan my PromptPay code.",
};
const resp = (id: string, persona: string, q: number, extra: Partial<RuleResponse> = {}): RuleResponse => ({
  id,
  persona_snapshot_id: persona,
  persona,
  question_position: q,
  status: "completed",
  response: TEXTS[id] ?? `Answer ${id}`,
  missing_information: null,
  flags: [],
  ...extra,
});

describe("rule findings", () => {
  it("reports a gap when at least half of the answers lack information", () => {
    const findings = ruleFindings(cfg, [
      resp("a", "A", 1, { missing_information: "No prices were provided" }),
      resp("b", "B", 1),
      resp("c", "A", 0),
    ]);
    const gap = findings.find((f) => f.type === "gap");
    expect(gap?.title).toMatch(/Q2/);
    expect(gap?.evidence_response_ids).toEqual(["a"]);
  });

  it("reports failed simulations as missing perspectives", () => {
    const findings = ruleFindings(cfg, [resp("a", "A", 0, { status: "failed", response: null }), resp("b", "B", 0)]);
    expect(findings.some((f) => f.title.includes("failed"))).toBe(true);
  });

  it("returns no findings for clean, distinct responses", () => {
    expect(ruleFindings(cfg, [resp("a", "A", 0), resp("b", "B", 0)])).toEqual([]);
  });
});

describe("evidence checks", () => {
  const input = {
    config: cfg,
    personas: [],
    responses: [
      { ref: "R1", persona: "A", question_position: 0, response: "x", concerns: [], sentiment: null, missing_information: null, flags: [], stimulus_refs: [] },
      { ref: "R2", persona: "B", question_position: 0, response: "y", concerns: [], sentiment: null, missing_information: null, flags: [], stimulus_refs: [] },
    ],
    stimuli: [],
  };
  const finding = { type: "theme" as const, title: "T", observation: "o", interpretation: "i", recommendation: "r", importance: "low" as const, evidence: ["R1"], quotes: [{ ref: "R1", quote: "x" }] };
  const both = [{ ref: "R1", quote: "x" }, { ref: "R2", quote: "y" }];

  it("rejects findings that cite responses that do not exist", () => {
    expect(evidenceProblem({ findings: [{ ...finding, evidence: ["R9"] }] }, input)).toMatch(/unknown refs R9/);
  });

  it("requires contradictions to cite two different participants", () => {
    expect(evidenceProblem({ findings: [{ ...finding, type: "contradiction", evidence: ["R1"] }] }, input)).toMatch(/two different/);
    expect(evidenceProblem({ findings: [{ ...finding, type: "contradiction", evidence: ["R1", "R2"], quotes: both }] }, input)).toBeNull();
  });

  it("rejects report points that cite unknown findings", () => {
    const report = {
      executive_summary: "s",
      hypothesis_assessment: { status: "mixed", explanation: "e" },
      key_findings: [{ text: "k", findings: ["F1"] }],
      needs_and_pain_points: [],
      concept_evaluation: [],
      pricing_positioning: [],
      contradictions_and_risks: [{ text: "c", findings: ["F7"] }],
      opportunities: [],
      recommended_actions: [],
      validation_plan: [],
    } as ReportOutput;
    expect(reportRefProblem(report, new Set(["F1"]))).toMatch(/F7/);
    expect(reportRefProblem(report, new Set(["F1", "F7"]))).toBeNull();
  });

  // Found by the reliability evaluation: findings named or counted participants they did not cite.
  it("rejects observations that name participants whose responses are not cited", () => {
    const named = { ...input, responses: input.responses.map((r, i) => ({ ...r, persona: ["Ploy", "Nok"][i] })) };
    expect(evidenceProblem({ findings: [{ ...finding, observation: "Ploy and Nok worried about price.", evidence: ["R1"] }] }, named)).toMatch(/names Nok/);
    expect(evidenceProblem({ findings: [{ ...finding, observation: "Ploy and Nok worried about price.", evidence: ["R1", "R2"] }] }, named)).toMatch(/without quoting them/);
    expect(evidenceProblem({ findings: [{ ...finding, observation: "Ploy and Nok worried about price.", evidence: ["R1", "R2"], quotes: both }] }, named)).toBeNull();
  });

  it("requires quotes to appear verbatim in the cited responses", () => {
    const long = { ...input, responses: [{ ...input.responses[0], response: "Honestly, \u201cUS$149\u201d a month is more than my rent." }] };
    const f = { ...finding, quotes: [{ ref: "R1", quote: "\"US$149\" a month is more than my rent" }] };
    expect(evidenceProblem({ findings: [f] }, long)).toBeNull();
    expect(evidenceProblem({ findings: [{ ...f, quotes: [{ ref: "R1", quote: "Honestly... more than my rent" }] }] }, long)).toBeNull();
    expect(evidenceProblem({ findings: [{ ...f, quotes: [{ ref: "R1", quote: "the price is fair" }] }] }, long)).toMatch(/does not appear verbatim/);
    expect(quoteAppears("MORE THAN   my rent.", "more than my rent")).toBe(true);
  });

  it("keeps only grounded findings when the model cannot fix them", () => {
    const bad = { ...finding, title: "Bad", quotes: [{ ref: "R1", quote: "invented words" }] };
    expect(keepGroundedFindings({ findings: [finding, bad] }, input)?.findings.map((f) => f.title)).toEqual(["T"]);
    expect(keepGroundedFindings({ findings: [bad] }, input)).toBeNull();
  });

  it("rejects counts larger than the cited participants, and percentages", () => {
    expect(evidenceProblem({ findings: [{ ...finding, observation: "2 of 2 participants liked it.", evidence: ["R1"] }] }, input)).toMatch(/only 1 participant/);
    expect(evidenceProblem({ findings: [{ ...finding, observation: "Both participants liked it.", evidence: ["R1", "R2"] }] }, input)).toBeNull();
    expect(evidenceProblem({ findings: [{ ...finding, observation: "50% of participants liked it.", evidence: ["R1"] }] }, input)).toMatch(/percentages/);
    expect(evidenceProblem({ findings: [{ ...finding, observation: "The idea was universally rejected.", evidence: ["R1"] }] }, input)).toMatch(/universally/);
  });

  it("rejects report counts above the participants behind the cited findings", () => {
    const report = {
      executive_summary: "Synthetic participants suggested the concept is unclear and needs validation with real customers.",
      hypothesis_assessment: { status: "mixed", explanation: "Mixed signals from synthetic participants." },
      key_findings: [{ text: "3 of 4 synthetic participants found the price too high.", findings: ["F1"] }],
      needs_and_pain_points: [],
      concept_evaluation: [],
      pricing_positioning: [],
      contradictions_and_risks: [],
      opportunities: [],
      recommended_actions: [],
      validation_plan: [],
    } as ReportOutput;
    expect(reportRefProblem(report, new Set(["F1"]), new Map([["F1", 2]]), 4)).toMatch(/only 2 participant/);
    expect(reportRefProblem(report, new Set(["F1"]), new Map([["F1", 3]]), 4)).toBeNull();
    const pct = { ...report, executive_summary: "75% of participants disliked the price; synthetic results need real validation." };
    expect(reportRefProblem(pct, new Set(["F1"]), new Map([["F1", 3]]), 4)).toMatch(/percentages/);
  });
});

describe("run comparison", () => {
  const f = (id: string, type: string, title: string) => ({ id, type, title, observation: "" });

  it("matches equivalent findings and flags unstable runs", () => {
    const a = {
      findings: [f("1", "pain_point", "Late payments are stressful"), f("2", "pricing", "Subscriptions rejected by budget users")],
      responses: [{ question_position: 0, sentiment: "negative", status: "completed" }],
    };
    const b = {
      findings: [f("3", "pain_point", "Late payments are stressful for freelancers"), f("4", "opportunity", "QR payments")],
      responses: [{ question_position: 0, sentiment: "positive", status: "completed" }],
    };
    const c = compareRuns(a, b);
    expect(c.matched).toHaveLength(1);
    expect(c.onlyA.map((x) => x.id)).toEqual(["2"]);
    expect(c.onlyB.map((x) => x.id)).toEqual(["4"]);
    expect(c.stability).toBe(0.5);
    expect(c.sentimentShifts[0].shift).toBe(1);
    expect(c.substantialDifference).toBe(true);
  });

  it("treats identical runs as stable", () => {
    const run = { findings: [f("1", "theme", "Spreadsheets are common")], responses: [] };
    const c = compareRuns(run, run);
    expect(c.stability).toBe(1);
    expect(c.substantialDifference).toBe(false);
  });
});

describe("usability findings", () => {
  const uxCfg: ExperimentConfig = {
    ...cfg,
    questions: [{ id: "t0", position: 0, text: "Find pricing", success_criteria: "Prices visible" }],
    target: { url: "https://example.com", allowed_domains: ["example.com"], max_steps_per_task: 10 },
  };
  const step = (response_id: string, i: number, extra: Partial<{ action_type: string; target_description: string; url_before: string; url_after: string; outcome: string }> = {}) => ({
    response_id,
    step_index: i,
    action_type: "click",
    target_description: 'link "Home"',
    url_before: "https://example.com/",
    url_after: "https://example.com/",
    outcome: "success",
    ...extra,
  });

  it("flags tasks that participants did not complete", () => {
    const f = usabilityFindings(
      uxCfg,
      [
        { id: "a", persona: "A", question_position: 0, task_outcome: "gave_up" },
        { id: "b", persona: "B", question_position: 0, task_outcome: "completed" },
      ],
      [],
    );
    expect(f[0].title).toBe("Q1 task not completed by 1 of 2 participants");
    expect(f[0].evidence_response_ids).toEqual(["a"]);
  });

  it("detects repeated clicks, back-and-forth navigation and blocked actions", () => {
    const steps = [
      step("a", 0),
      step("a", 1),
      step("a", 2),
      step("b", 0, { target_description: 'link "X"', url_after: "https://example.com/x" }),
      step("b", 1, { target_description: 'link "Y"', url_after: "https://example.com/y" }),
      step("b", 2, { target_description: 'link "X"', url_after: "https://example.com/x" }),
      step("c", 0, { outcome: "denied" }),
    ];
    const attempts = ["a", "b", "c"].map((id) => ({ id, persona: id, question_position: 0, task_outcome: "completed" }));
    const titles = usabilityFindings(uxCfg, attempts, steps).map((f) => `${f.title}:${f.evidence_response_ids.join(",")}`);
    expect(titles).toContain("Participants repeated the same click:a");
    expect(titles).toContain("Participants navigated back and forth:b");
    expect(titles).toContain("Some actions were blocked or denied:c");
  });
});

describe("offered experiment types", () => {
  it("offers only usability tests by default, keeping an existing experiment's own type", () => {
    expect(offeredExperimentTypes(false)).toEqual(["usability_test"]);
    expect(offeredExperimentTypes(false, "usability_test")).toEqual(["usability_test"]);
    expect(offeredExperimentTypes(false, "pricing_exploration")).toEqual(["usability_test", "pricing_exploration"]);
  });

  it("offers every type when interview types are turned on", () => {
    expect(offeredExperimentTypes(true)).toEqual([...EXPERIMENT_TYPES]);
  });
});
