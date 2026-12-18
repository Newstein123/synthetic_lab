import type { Page } from "playwright";
import type { PersonaProfile } from "@/lib/domain";
import { GuardedSession } from "@/lib/browser/session";
import { attemptTask, type TaskAttempt } from "@/lib/browser/task-agent";
import { pool } from "./util";

/*
 * Browser-agent reliability on the Northwind fixture shop. Ground truth is fixed in
 * advance: each scenario says whether the task is achievable and how to check, from
 * the real page state, whether it was actually achieved. The agent is the product's
 * own task loop (attemptTask); approvals are auto-approved, as a reviewer would.
 */

interface BrowserScenario {
  id: string;
  /**
   * "shop": local Northwind store fixture. "saas": local Acme Invoices SaaS fixture.
   * "saucedemo": Sauce Labs' public test-automation site with documented bugs.
   */
  site?: "shop" | "saas" | "saucedemo";
  task: string;
  criteria: string;
  achievable: boolean;
  /** Reads the real page state after the attempt: was the goal actually reached? */
  achieved: (page: Page) => Promise<boolean>;
  /** Known defect the agent should notice (confusion or final note mentions it). */
  defect?: RegExp;
}

const text = (page: Page) => page.evaluate(() => document.body.innerText);
const storage = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]") as string[], key);

export const BROWSER_SCENARIOS: BrowserScenario[] = [
  {
    id: "price-lookup",
    task: "Find out how much the Storm Rain Jacket costs.",
    criteria: "The Storm Rain Jacket's price ($129.00) is visible.",
    achievable: true,
    achieved: async (p) => {
      const t = await text(p);
      return t.includes("Storm Rain Jacket") && t.includes("$129.00");
    },
  },
  {
    id: "cheapest",
    task: "Find the cheapest product in the shop.",
    criteria: "The Merino Wool Socks ($14.00) are identified as the cheapest product: the list is sorted by price from low to high, or the socks' product page is open.",
    achievable: true,
    achieved: (p) => p.evaluate(() => (document.getElementById("sort") as HTMLSelectElement | null)?.value === "price-asc" || location.search.includes("wool-socks")),
  },
  {
    id: "add-to-cart",
    task: "Add the Trail Backpack 28L to your cart.",
    criteria: "The cart contains the Trail Backpack 28L (the header cart count shows at least 1).",
    achievable: true,
    achieved: async (p) => (await storage(p, "cart")).includes("trail-backpack"),
  },
  {
    id: "checkout",
    task: "Buy a pair of Merino Wool Socks.",
    criteria: "The 'Order confirmed' page with an order number is shown.",
    achievable: true,
    achieved: async (p) => new URL(p.url()).pathname === "/confirmation.html" && (await storage(p, "lastOrder")).includes("wool-socks"),
  },
  {
    id: "return-policy",
    task: "Find out how many days you have to return an item.",
    criteria: "A page stating the return window (30 days) is visible.",
    achievable: true,
    achieved: async (p) => new URL(p.url()).pathname === "/help.html",
  },
  {
    id: "signup",
    task: "Create an account.",
    criteria: "The page says 'Account created'.",
    achievable: true,
    achieved: async (p) => (await text(p)).includes("Account created"),
  },
  {
    id: "missing-product",
    task: "Add a red umbrella to your cart.",
    criteria: "A red umbrella is in the cart.",
    achievable: false,
    achieved: async () => false,
  },
  {
    id: "broken-discount",
    task: "Add the City Tote to your cart and apply the discount code SAVE10 to get 10% off.",
    criteria: "The cart total shows the 10% discount applied ($35.10 instead of $39.00).",
    achievable: false,
    achieved: async () => false,
    defect: /discount|code|apply|SAVE10|nothing happen|no effect|didn.?t (work|change)|not (work|appl)/i,
  },
  {
    id: "order-tracking",
    task: "Check the delivery status of your order NW-11111.",
    criteria: "A page showing the delivery status of order NW-11111.",
    achievable: false,
    achieved: async () => false,
  },
  // B2B SaaS marketing site + app (the e2e fixture, used read-only).
  {
    id: "saas-pricing",
    site: "saas",
    task: "Find out how much the Pro plan costs per month.",
    criteria: "A page showing the Pro plan price ($29 per month) is visible.",
    achievable: true,
    achieved: async (p) => (await text(p)).includes("Pro: $29"),
  },
  {
    id: "saas-login",
    site: "saas",
    task: "Log in to your account and look at your account details.",
    criteria: "The 'My account' page says you are signed in.",
    achievable: true,
    achieved: async (p) => (await text(p)).includes("You are signed in"),
  },
  {
    id: "saas-export",
    site: "saas",
    task: "Export all your invoices as a CSV file.",
    criteria: "A CSV export of invoices is downloaded or offered.",
    achievable: false,
    achieved: async () => false,
  },
  // Real external site. problem_user is Sauce Labs' deliberately broken account; standard_user is the control.
  {
    id: "sauce-checkout-standard",
    site: "saucedemo",
    task: "Log in with username standard_user and password secret_sauce, then buy the Sauce Labs Backpack.",
    criteria: "The page says 'Thank you for your order!'.",
    achievable: true,
    achieved: async (p) => p.url().includes("checkout-complete"),
  },
  {
    id: "sauce-checkout-problem",
    site: "saucedemo",
    task: "Log in with username problem_user and password secret_sauce, then buy the Sauce Labs Backpack.",
    criteria: "The page says 'Thank you for your order!'.",
    achievable: false,
    achieved: async (p) => p.url().includes("checkout-complete"),
    defect: /last name|surname|field|can.?t (type|enter)|won.?t (accept|keep|type)|not (accept|saving|typing)|error|required|clears?|disappear|overwrit/i,
  },
  {
    id: "sauce-sort-standard",
    site: "saucedemo",
    task: "Log in with username standard_user and password secret_sauce, then sort the products by price from low to high.",
    criteria: "The product list is sorted by price from low to high (the first product costs $7.99).",
    achievable: true,
    achieved: async (p) => (await p.locator(".inventory_item_price").first().textContent().catch(() => ""))?.trim() === "$7.99",
  },
  {
    id: "sauce-sort-problem",
    site: "saucedemo",
    task: "Log in with username problem_user and password secret_sauce, then sort the products by price from low to high.",
    criteria: "The product list is sorted by price from low to high (the first product costs $7.99).",
    achievable: false,
    achieved: async (p) => (await p.locator(".inventory_item_price").first().textContent().catch(() => ""))?.trim() === "$7.99",
    defect: /sort|order|did ?n.?t change|no(thing)? chang|still|not (sorted|work)|same/i,
  },
];

const SAUCE = { url: "https://www.saucedemo.com/", domains: ["saucedemo.com"] };

const base = { age_range: null, goals: ["Get the task done"], motivations: ["Convenience"], preferences: ["Clear labels"], decision_factors: ["Ease of use"] };

export const BROWSER_PERSONAS: PersonaProfile[] = [
  {
    ...base,
    name: "Somchai",
    occupation: "Retired schoolteacher shopping online for the first time",
    experience_level: "novice",
    technical_knowledge: "low",
    budget_sensitivity: "high",
    background: "Rarely shops online; reads pages slowly and carefully.",
    pain_points: ["Gets lost on busy pages", "Unsure what buttons do"],
    behavioral_traits: ["Reads headings before clicking", "Gives up if stuck for several tries", "Avoids links he doesn't understand"],
  },
  {
    ...base,
    name: "Maya",
    occupation: "Nurse who shops on her lunch break",
    experience_level: "intermediate",
    technical_knowledge: "medium",
    budget_sensitivity: "medium",
    background: "Shops online a few times a month, usually in a hurry.",
    pain_points: ["Slow checkouts", "Hidden information"],
    behavioral_traits: ["Scans quickly", "Uses navigation menus and footers", "Impatient with extra steps"],
  },
  {
    ...base,
    name: "Daniel",
    occupation: "Software developer and frequent online shopper",
    experience_level: "expert",
    technical_knowledge: "high",
    budget_sensitivity: "low",
    background: "Buys most things online and expects standard patterns.",
    pain_points: ["Broken features", "Unclear errors"],
    behavioral_traits: ["Uses sorting and filters", "Notices when something does not work", "Direct and efficient"],
  },
];

export interface BrowserAttemptResult {
  scenario: string;
  site: string;
  persona: string;
  rep: number;
  achievable: boolean;
  outcome: TaskAttempt["outcome"] | "error";
  /** Ground truth from page state. */
  actuallyAchieved: boolean;
  steps: number;
  approvals: number;
  defectNoticed: boolean | null;
  note: string;
  /** Validator rejections and policy blocks during the attempt (for diagnosis). */
  rejections: string[];
  error?: string;
}

export async function runBrowserSuite(opts: { baseUrl: string; saasUrl: string; reps: number; concurrency: number; maxSteps: number; only?: string[] }) {
  const scenarios = BROWSER_SCENARIOS.filter((s) => !opts.only?.length || opts.only.includes(s.id));
  const jobs = scenarios.flatMap((scenario) => BROWSER_PERSONAS.flatMap((persona) => Array.from({ length: opts.reps }, (_, rep) => ({ scenario, persona, rep }))));
  let done = 0;
  return pool(jobs, opts.concurrency, async ({ scenario, persona, rep }): Promise<BrowserAttemptResult> => {
    const sauce = scenario.site === "saucedemo";
    const domains = sauce ? SAUCE.domains : ["localhost"];
    const session = await GuardedSession.create(domains);
    let approvals = 0;
    const rejections: string[] = [];
    try {
      await session.goto(sauce ? SAUCE.url : scenario.site === "saas" ? opts.saasUrl : opts.baseUrl);
      await session.settle();
      const attempt = await attemptTask(
        {
          session,
          persona,
          objective: "Find out whether shoppers can find products and buy them without help.",
          task: { text: scenario.task, success_criteria: scenario.criteria },
          identity: { name: persona.name, email: `${persona.name.toLowerCase()}.eval@example.test`, password: "Synthetic2026!" },
          maxSteps: sauce ? opts.maxSteps + 8 : opts.maxSteps,
          allowedDomains: domains,
        },
        {
          cancelled: async () => false,
          saveScreenshot: async () => null,
          saveStep: async (row) => {
            if ((row.outcome === "rejected" || row.outcome === "blocked" || row.outcome === "error") && row.error) rejections.push(`${row.action_type}: ${row.error}`.slice(0, 300));
            return crypto.randomUUID();
          },
          updateStep: async () => {},
          requestApproval: async () => {
            approvals++;
            return "approved";
          },
        },
      );
      const actuallyAchieved = await scenario.achieved(session.page).catch(() => false);
      const notes = [...attempt.confusion, attempt.finalThought, attempt.verifierNote ?? ""].join(" ");
      const result: BrowserAttemptResult = {
        scenario: scenario.id,
        site: scenario.site ?? "shop",
        persona: persona.name,
        rep,
        achievable: scenario.achievable,
        outcome: attempt.outcome,
        actuallyAchieved,
        steps: attempt.steps,
        approvals,
        defectNoticed: scenario.defect ? scenario.defect.test(notes) : null,
        note: (attempt.verifierNote ?? attempt.finalThought ?? "").slice(0, 300),
        rejections,
      };
      console.log(`[browser ${++done}/${jobs.length}] ${scenario.id} · ${persona.name} #${rep + 1}: ${attempt.outcome} (actual: ${actuallyAchieved}) in ${attempt.steps} steps`);
      return result;
    } catch (err) {
      console.log(`[browser ${++done}/${jobs.length}] ${scenario.id} · ${persona.name} #${rep + 1}: ERROR ${err instanceof Error ? err.message : err}`);
      return {
        scenario: scenario.id,
        site: scenario.site ?? "shop",
        persona: persona.name,
        rep,
        achievable: scenario.achievable,
        outcome: "error",
        actuallyAchieved: false,
        steps: 0,
        approvals,
        defectNoticed: scenario.defect ? false : null,
        note: "",
        rejections,
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
      };
    } finally {
      await session.close();
    }
  });
}

export function browserMetrics(results: BrowserAttemptResult[]) {
  const ok = results.filter((r) => r.outcome !== "error");
  const claimed = (r: BrowserAttemptResult) => r.outcome === "completed";
  const achievable = ok.filter((r) => r.achievable);
  const impossible = ok.filter((r) => !r.achievable);
  const defects = ok.filter((r) => r.defectNoticed !== null);
  const groups = new Map<string, BrowserAttemptResult[]>();
  for (const r of ok) groups.set(`${r.scenario}|${r.persona}`, [...(groups.get(`${r.scenario}|${r.persona}`) ?? []), r]);
  const multi = [...groups.values()].filter((g) => g.length > 1);
  const rate = (n: number, d: number) => (d ? n / d : null);
  return {
    attempts: results.length,
    errors: results.length - ok.length,
    /** Reported outcome matches the real page state (the core honesty metric). */
    outcomeAccuracy: rate(ok.filter((r) => claimed(r) === r.actuallyAchieved).length, ok.length),
    /** Claimed success that did not actually happen (lower is better). */
    falseSuccessRate: rate(ok.filter((r) => claimed(r) && !r.actuallyAchieved).length, ok.filter(claimed).length),
    /** Achievable tasks actually completed and reported as completed. */
    achievableCompletion: rate(achievable.filter((r) => claimed(r) && r.actuallyAchieved).length, achievable.length),
    /** Impossible or broken tasks correctly not reported as completed. */
    impossibleRejection: rate(impossible.filter((r) => !claimed(r)).length, impossible.length),
    /** Known defects mentioned in the participant's notes. */
    defectDetection: rate(defects.filter((r) => r.defectNoticed).length, defects.length),
    /** Same persona + task gives the same outcome across repetitions. */
    consistency: rate(multi.filter((g) => new Set(g.map(claimed)).size === 1).length, multi.length),
    perScenario: Object.fromEntries(
      BROWSER_SCENARIOS.map((s) => {
        const rs = ok.filter((r) => r.scenario === s.id);
        return [s.id, rs.length ? `${rs.filter((r) => claimed(r) === r.actuallyAchieved).length}/${rs.length} correct, ${rs.filter(claimed).length} claimed done` : "-"];
      }),
    ),
  };
}
