import { describe, expect, it } from "vitest";

/*
 * Calls the real Gemini API through every AI service. Costs a few cents and
 * takes about a minute. Run with: npm run test:live (needs GEMINI_API_KEY).
 */
try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
delete process.env.AI_PROVIDER;

const { generatePersonas } = await import("@/lib/ai/persona-generator");
const { suggestExperimentPlan } = await import("@/lib/ai/experiment-planner");
const { simulateResponse } = await import("@/lib/ai/simulation-engine");
const { evaluatePersonaAnswers } = await import("@/lib/ai/response-validator");
const { analyzeResponses } = await import("@/lib/ai/research-analyzer");
const { generateReport } = await import("@/lib/ai/report-generator");

const product = {
  name: "InvoicePro",
  description: "An invoicing SaaS for freelancers and small businesses.",
  problem_statement: "Freelancers struggle with complicated invoicing tools.",
  target_audience: "Freelancers and small businesses",
  target_market: "Southeast Asia",
};
const config = {
  experiment: { id: "e", name: "Freelancer invoicing", type: "problem_discovery", objective: "Understand invoicing pain", hypothesis: "Freelancers want a simpler tool", additional_context: "", evaluation_criteria: ["Pain severity"] },
  project: { ...product, industry: "SaaS", product_stage: "prototype" },
  questions: [
    { id: "q0", position: 0, text: "How do you create and send invoices today?" },
    { id: "q1", position: 1, text: "How do you feel about paying a monthly subscription for invoicing?" },
  ],
  participants: [],
};

async function renderScreenshot(html: string) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  await page.setContent(html);
  const png = await page.screenshot();
  await browser.close();
  return png.toString("base64");
}

const PRICING_HTML = `<body style="font-family:sans-serif;padding:32px">
  <h1>InvoicePro pricing</h1>
  <div style="display:flex;gap:24px">
    <div style="border:1px solid #ccc;padding:16px;width:260px"><h2>Pro</h2><p style="font-size:32px">$29/month</p><p>Unlimited invoices, Xero sync, 5 team members</p><button>Start trial</button></div>
    <div style="border:1px solid #ccc;padding:16px;width:260px"><h2>Business</h2><p style="font-size:32px">$79/month</p><p>Everything in Pro, priority support</p><button>Contact sales</button></div>
  </div>
  <p style="font-size:9px;color:#bbb;margin-top:300px">A free plan for up to 3 invoices per month is available on request.</p>
</body>`;

describe.runIf(process.env.GEMINI_API_KEY)("live Gemini pipeline", () => {
  it("reacts to an attached screenshot and cites it", async () => {
    const image = await renderScreenshot(PRICING_HTML);
    const persona = {
      name: "Linh",
      occupation: "First-year freelance designer",
      age_range: null,
      experience_level: "novice" as const,
      technical_knowledge: "medium" as const,
      budget_sensitivity: "high" as const,
      background: "New freelancer with irregular income.",
      goals: ["Get paid on time"],
      motivations: ["Stable income"],
      pain_points: ["Irregular income makes subscriptions risky"],
      preferences: ["Free tools"],
      decision_factors: ["Price"],
      behavioral_traits: ["Skims pages quickly"],
    };
    const r = await simulateResponse(
      { config, persona, question: "Look at this pricing page. Would you sign up? What do you notice first?", previous: [], stimuli: [{ ref: "S1", caption: "Pricing page" }] },
      [{ mimeType: "image/png", data: image }],
    );
    console.log("screenshot response:", r.data.response, "| refs:", r.data.stimulus_refs);
    expect(r.data.stimulus_refs).toContain("S1");
    // The answer should be grounded in what is visible (the $29 / $79 prices).
    expect(r.data.response).toMatch(/29|79/);
  }, 120_000);

  it("runs persona generation → simulation → evaluation → analysis → report", async () => {
    const personas = await generatePersonas({ count: 3, target_audience: product.target_audience, industry: "SaaS", market: product.target_market, context: "", product, existing: [] });
    expect(personas.provider).toBe("gemini");
    expect(personas.data).toHaveLength(3);
    console.log("personas:", personas.data.map((p) => `${p.name} (${p.occupation}, budget ${p.budget_sensitivity})`));

    const plan = await suggestExperimentPlan({ type: "pricing_exploration", objective: "Explore pricing", hypothesis: "", additional_context: "", product });
    expect(plan.data.questions.length).toBeGreaterThanOrEqual(3);

    const responses = [];
    for (const [pi, persona] of personas.data.slice(0, 2).entries()) {
      const previous: { question: string; response: string }[] = [];
      for (const q of config.questions) {
        const r = await simulateResponse({ config, persona, question: q.text, previous, stimuli: [] });
        previous.push({ question: q.text, response: r.data.response });
        responses.push({ ref: `R${responses.length + 1}`, persona: persona.name, pi, question_position: q.position, ...r.data });
      }
    }
    console.log("sample response:", responses[0].response);

    const evaluation = await evaluatePersonaAnswers({
      persona: personas.data[0],
      answers: responses.filter((r) => r.pi === 0).map((r, i) => ({ ref: `A${i + 1}`, question: config.questions[r.question_position].text, response: r.response })),
      stimuli: [],
    });
    expect(evaluation.flags).toBeInstanceOf(Map);

    const analysis = await analyzeResponses({
      config,
      personas: personas.data.slice(0, 2).map((p) => ({ name: p.name, summary: p.occupation })),
      responses: responses.map((r) => ({ ref: r.ref, persona: r.persona, question_position: r.question_position, response: r.response, concerns: r.concerns, sentiment: r.sentiment, missing_information: r.missing_information, flags: [], stimulus_refs: r.stimulus_refs })),
      stimuli: [],
    });
    expect(analysis.data.findings.length).toBeGreaterThan(0);
    console.log("findings:", analysis.data.findings.map((f) => `[${f.type}] ${f.title} ← ${f.evidence.join(",")}`));

    const report = await generateReport({
      config,
      findings: analysis.data.findings.map((f, i) => ({ ref: `F${i + 1}`, type: f.type, title: f.title, observation: f.observation, interpretation: f.interpretation, recommendation: f.recommendation, importance: f.importance, participants: 2 })),
      stats: { participants: 2, questions: 2, completed: responses.length, failed: 0, flagged: 0 },
    });
    expect(report.data.validation_plan.length).toBeGreaterThan(0);
    console.log("summary:", report.data.executive_summary);
  }, 300_000);
});

describe.runIf(process.env.GEMINI_API_KEY)("live Gemini browser agent", () => {
  it("finds pricing on the fixture site using only validated actions", async () => {
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
    const { spawn } = await import("node:child_process");
    const server = spawn("node", ["tests/fixtures/serve.mjs"], { env: { ...process.env, PORT: "4175" }, stdio: "ignore" });
    await new Promise((r) => setTimeout(r, 800));
    const { GuardedSession } = await import("@/lib/browser/session");
    const { observe, captureScreenshot } = await import("@/lib/browser/observe");
    const { validateAction, executeAction, actionRecord } = await import("@/lib/browser/actions");
    const { planNextAction, verifyTaskCompletion } = await import("@/lib/ai/browser-agent");
    const session = await GuardedSession.create(["localhost"]);
    const persona = {
      name: "Linh", occupation: "Freelance designer", age_range: null, experience_level: "novice" as const, technical_knowledge: "medium" as const,
      budget_sensitivity: "high" as const, background: "New freelancer.", goals: ["Know the cost"], motivations: ["Save money"], pain_points: ["Hidden prices"],
      preferences: ["Clear pricing"], decision_factors: ["Price"], behavioral_traits: ["Scrolls and scans footers when lost"],
    };
    const task = { text: "Find out how much the product costs.", success_criteria: "A page showing plan prices is visible." };
    const history: string[] = [];
    let completed = false;
    try {
      await session.goto("http://localhost:4175/");
      await session.settle();
      for (let step = 1; step <= 8 && !completed; step++) {
        const obs = await observe(session.page);
        const shot = await captureScreenshot(session.page);
        const plan = (await planNextAction({ persona, objective: "", task, identity: { name: "Linh", email: "linh@example.test", password: "Synth1!" }, step, maxSteps: 8, history, observation: obs }, shot)).data;
        const v = await validateAction(plan, obs, ["localhost"]);
        if (!v.ok) {
          history.push(`#${step} rejected: ${v.error}`);
          continue;
        }
        if (v.action.type === "finish") {
          const verdict = (await verifyTaskCompletion({ task, claim: plan.thought, observation: obs, notes: [] }, shot)).data;
          completed = v.action.status === "completed" && verdict.completed;
          console.log(`step ${step}: finish(${v.action.status}) verified=${verdict.completed} — ${verdict.evidence}`);
          break;
        }
        await executeAction(session.page, v.action);
        await session.settle();
        const rec = actionRecord(v.action);
        console.log(`step ${step}: ${rec.action_type} ${rec.target_description ?? rec.value ?? ""} → ${session.page.url()}${plan.confusion ? ` (confusion: ${plan.confusion})` : ""}`);
        history.push(`#${step} ${rec.action_type} ${rec.target_description ?? ""} (now at ${session.page.url()})`);
      }
    } finally {
      await session.close();
      server.kill();
    }
    expect(completed).toBe(true);
  }, 300_000);
});
