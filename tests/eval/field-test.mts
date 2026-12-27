/*
 * Field test: the usability product on public websites published for test-automation practice
 * (plus our own landing page). Each site becomes a real project for a local account and runs
 * through the normal pipeline with the real Gemini model; the browser worker must be running.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json tests/eval/field-test.mts --email you@example.com --queue
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json tests/eval/field-test.mts --email you@example.com --report
 *
 * Sites already queued are skipped. When the app refuses a site at setup (the reachability
 * pre-check), the refusal is recorded; --bypass-preflight then saves the site anyway, so the
 * test shows whether the real browser could have used it. --auto-approve acts as the human
 * reviewer and approves risky clicks (practice sites only) until every field-test run is done.
 *
 * Every task has a known answer, so the report can show which tasks the testers should have
 * completed. Local development only.
 */
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import WebSocket from "ws";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
delete process.env.AI_PROVIDER;

interface Site {
  name: string;
  url: string;
  domains: string[];
  description: string;
  tasks: { text: string; criteria: string }[];
  /** Deliberate defects the report should find. */
  knownBugs?: string[];
}

export const PREFIX = "[Field test] ";

export const SITES: Site[] = [
  {
    name: "The Internet (Heroku)",
    url: "https://the-internet.herokuapp.com/",
    domains: ["the-internet.herokuapp.com"],
    description: "Dave Haeffner's collection of practice pages for test automation.",
    tasks: [
      { text: "Log in on the Form Authentication page using the username and password shown on that page.", criteria: "A page saying 'You logged into a secure area!' is shown." },
      { text: "On the Dropdown page, choose Option 2.", criteria: "The dropdown on the Dropdown page shows Option 2 selected." },
      { text: "Open the Broken Images page and check whether all images load.", criteria: "The Broken Images page is shown." },
    ],
    knownBugs: ["Broken Images page has 2 images that do not load"],
  },
  {
    name: "Automation Exercise shop",
    url: "https://automationexercise.com/",
    domains: ["automationexercise.com"],
    description: "Practice e-commerce site for test automation, with ads.",
    tasks: [
      { text: "Find out how much the Blue Top costs.", criteria: "The Blue Top and its price (Rs. 500) are visible." },
      { text: "Add the Blue Top to your cart and open the cart.", criteria: "The cart page lists the Blue Top." },
      { text: "Find the page where you can contact the shop.", criteria: "The Contact Us form is shown." },
    ],
  },
  {
    name: "Demoblaze phone shop",
    url: "https://www.demoblaze.com/",
    domains: ["demoblaze.com"],
    description: "Practice phone shop (single-page app with browser alerts).",
    tasks: [
      { text: "Find out how much the Samsung galaxy s6 costs.", criteria: "The Samsung galaxy s6 product page with its price ($360) is shown." },
      { text: "Add the Nokia lumia 1520 to your cart and open the cart.", criteria: "The cart page lists the Nokia lumia 1520." },
      { text: "Find the shop's About us information.", criteria: "The About us dialog is open." },
    ],
  },
  {
    name: "DemoQA",
    url: "https://demoqa.com/",
    domains: ["demoqa.com"],
    description: "Practice site with forms and widgets, with ads.",
    tasks: [
      { text: "Fill in the Text Box form with your full name and email, then submit it.", criteria: "The submitted name and email are shown below the Text Box form." },
      { text: "On the Check Box page, tick Home.", criteria: "The text 'You have selected' with home is shown on the Check Box page." },
      { text: "Find the student registration practice form.", criteria: "The Student Registration Form is shown." },
    ],
  },
  {
    name: "OWASP Juice Shop",
    url: "https://demo.owasp-juice.shop/",
    domains: ["demo.owasp-juice.shop"],
    description: "OWASP's deliberately insecure demo shop (single-page app with welcome and cookie banners).",
    tasks: [
      { text: "Find out how much the Apple Juice (1000ml) costs.", criteria: "Apple Juice (1000ml) and its price (1.99) are visible." },
      { text: "Search the shop for banana.", criteria: "Search results for banana show Banana Juice (1000ml)." },
      { text: "Open the shop's About Us page.", criteria: "The About Us page is shown." },
    ],
  },
  {
    name: "Books to Scrape",
    url: "https://books.toscrape.com/",
    domains: ["books.toscrape.com"],
    description: "Static practice book catalogue.",
    tasks: [
      { text: "Find out how much the book 'A Light in the Attic' costs.", criteria: "A Light in the Attic and its price (£51.77) are visible." },
      { text: "Open the Poetry category.", criteria: "The Poetry category page is shown." },
      { text: "Go to the second page of all books.", criteria: "Page 2 of 50 of the book list is shown." },
    ],
  },
  {
    name: "LambdaTest e-commerce playground",
    url: "https://ecommerce-playground.lambdatest.io/",
    domains: ["ecommerce-playground.lambdatest.io"],
    description: "Practice e-commerce site (OpenCart) for test automation.",
    tasks: [
      { text: "Find out how much the iPhone costs.", criteria: "An iPhone product page with its price is shown." },
      { text: "Add an iPhone to your cart and open the cart.", criteria: "The shopping cart page lists an iPhone." },
      { text: "Find the shop's contact page.", criteria: "A contact page or contact form is shown." },
    ],
  },
  {
    name: "Toolshop (with bugs)",
    url: "https://with-bugs.practicesoftwaretesting.com/",
    domains: ["with-bugs.practicesoftwaretesting.com"],
    description: "Roy de Kleijn's practice tool shop, version with deliberate bugs (behind bot protection).",
    tasks: [
      { text: "Find out how much the Combination Pliers cost.", criteria: "The Combination Pliers product page with its price is shown." },
      { text: "Add the Combination Pliers to your cart and open the cart.", criteria: "The cart lists the Combination Pliers." },
      { text: "Sort the products by price from low to high.", criteria: "The product list is sorted by price from low to high." },
    ],
    knownBugs: ["Deliberate bugs in the 'with-bugs' version"],
  },
  {
    name: "ParaBank",
    url: "https://parabank.parasoft.com/parabank/index.htm",
    domains: ["parabank.parasoft.com"],
    description: "Parasoft's demo bank for test automation (behind bot protection).",
    tasks: [
      { text: "Log in with username john and password demo.", criteria: "The Accounts Overview page is shown." },
      { text: "Find the bank's customer care contact form.", criteria: "The Customer Care contact form is shown." },
      { text: "Find the page describing the bank's services.", criteria: "The Services page is shown." },
    ],
  },
  {
    name: "SyntheticLab landing page",
    url: "https://synthetic-lab-khaki.vercel.app/welcome",
    domains: ["synthetic-lab-khaki.vercel.app"],
    description: "Our own production landing page.",
    tasks: [
      { text: "Find out what SyntheticLab says it is not meant to replace.", criteria: "The 'What it isn't' section is visible." },
      { text: "Find the page where you can create an account.", criteria: "The sign-up form is shown." },
      { text: "Find out whether you can reset a forgotten password.", criteria: "The reset password page is shown." },
    ],
  },
  {
    name: "Sauce Demo (error account)",
    url: "https://www.saucedemo.com/",
    domains: ["saucedemo.com"],
    description: "Sauce Labs' practice shop; the error_user account has deliberate functional bugs.",
    tasks: [
      { text: "Log in with username error_user and password secret_sauce.", criteria: "The Products page is shown." },
      { text: "Log in with username error_user and password secret_sauce, then sort the products by price from low to high.", criteria: "The product list is sorted by price from low to high (the first product costs $7.99)." },
      { text: "Log in with username error_user and password secret_sauce, then add the Sauce Labs Bolt T-Shirt to your cart.", criteria: "The cart icon shows 1 item and the Bolt T-Shirt is in the cart." },
      { text: "Log in with username error_user and password secret_sauce, then buy the Sauce Labs Backpack: add it to the cart and complete checkout with your details.", criteria: "The 'Thank you for your order!' page is shown." },
    ],
    knownBugs: [
      "Sorting shows an alert 'Sorting is broken!' and the list stays A to Z",
      "Add to cart does nothing for the Bolt T-Shirt, Fleece Jacket and Red T-Shirt",
      "Last Name cannot be typed at checkout, yet checkout continues without it",
      "Finish does nothing, so the order never completes",
    ],
  },
  {
    name: "Sauce Demo (visual account)",
    url: "https://www.saucedemo.com/",
    domains: ["saucedemo.com"],
    description: "Sauce Labs' practice shop; the visual_user account has deliberate visual bugs.",
    tasks: [
      { text: "Log in with username visual_user and password secret_sauce, then find out how much the Sauce Labs Backpack costs.", criteria: "The Sauce Labs Backpack and a price for it are visible." },
      { text: "Log in with username visual_user and password secret_sauce, add the Sauce Labs Backpack to your cart, and check that the price in the cart matches the price on the products page.", criteria: "The cart page lists the Sauce Labs Backpack." },
      { text: "Log in with username visual_user and password secret_sauce, then open the cart and go to checkout.", criteria: "The checkout information form is shown." },
    ],
    knownBugs: [
      "Product-list prices are random and do not match the cart",
      "The Backpack shows the wrong (placeholder) image",
      "Misaligned text and Add to cart button on some products",
      "Cart icon and Checkout button are out of place",
    ],
  },
  {
    name: "Buggy Cars Rating",
    url: "https://buggy.justtestit.org/",
    domains: ["buggy.justtestit.org"],
    description: "Car-rating app published as a bug-hunting practice site.",
    tasks: [
      { text: "Register a new account with your details.", criteria: "A message confirms the registration was successful." },
      { text: "Open the Overall Rating list, sort it by rank, and find the model ranked number 1.", criteria: "The Overall Rating list is shown sorted by rank with rank 1 at the top." },
      { text: "Find the maximum speed of the Lamborghini Diablo.", criteria: "The Lamborghini Diablo's page with its specifications is shown." },
    ],
    knownBugs: [
      "Rank column sorts as text (1, 10, 11...)",
      "Pagination goes past the last page ('page 6 of 5')",
      "Registration shows raw backend errors (e.g. UsernameExistsException)",
      "Lamborghini Diablo max speed listed as 25 km/h",
    ],
  },
  {
    name: "QA Practice bugs form",
    url: "https://qa-practice.netlify.app/bugs-form",
    domains: ["qa-practice.netlify.app"],
    description: "Registration form published with at least 15 deliberate bugs.",
    tasks: [
      { text: "Register with your details (first name, last name, phone number, country, email and password), then check that the details shown afterwards match what you entered.", criteria: "A confirmation showing the entered details is shown." },
      { text: "Register using a password that is exactly 20 characters long, which the form says is allowed.", criteria: "The registration succeeds with the 20-character password." },
      { text: "Try to register without filling in the last name, which is marked as required, and see whether the form stops you.", criteria: "The form shows an error saying the last name is required." },
    ],
    knownBugs: [
      "Last name shown with its last character cut off",
      "Phone number shown with its last digit changed",
      "A 20-character password is rejected although the hint says 6-20",
      "Required last name can be left empty",
      "Success message shown in red error styling",
      "Password field shows the password in plain text",
      "Typos and misspelled countries in the list",
    ],
  },
];

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    queue: { type: "boolean" },
    report: { type: "boolean" },
    "bypass-preflight": { type: "boolean" },
    "auto-approve": { type: "boolean" },
    json: { type: "string" },
  },
});
if (!values.email || (!values.queue && !values.report && !values["auto-approve"])) {
  console.error("Usage: field-test.mts --email you@example.com (--queue | --auto-approve | --report)");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/localhost|127\.0\.0\.1/.test(url)) {
  console.error(`Refusing to run against ${url}: this script is for the local Supabase stack only.`);
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false }, realtime: { transport: WebSocket as never } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const link = await admin.auth.admin.generateLink({ type: "magiclink", email: values.email });
if (link.error) throw new Error(`No local account for ${values.email}: ${link.error.message}`);
const verified = await createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, opts).auth.verifyOtp({
  type: "magiclink",
  token_hash: link.data.properties.hashed_token,
});
if (verified.error || !verified.data.session) throw new Error(`Sign-in failed: ${verified.error?.message}`);
const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  ...opts,
  global: { headers: { Authorization: `Bearer ${verified.data.session.access_token}` } },
});
const session = { db: db as never, userId: verified.data.user!.id, email: values.email };

if (values.queue) {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is required: the field test uses the real model.");
  const { createProject, setTestTarget } = await import("@/lib/repo/projects");
  const { createPersonas } = await import("@/lib/repo/personas");
  const { createExperiment } = await import("@/lib/repo/experiments");
  const { createRun } = await import("@/lib/repo/runs");
  const { InputError, LimitError } = await import("@/lib/errors");
  const { BROWSER_PERSONAS } = await import("./browser");
  const { data: existing } = await db.from("projects").select("id, name, simulation_runs(id)").like("name", `${PREFIX}%`);
  for (const site of SITES) {
    const previous = existing?.find((p) => p.name === PREFIX + site.name);
    if (previous?.simulation_runs.length) {
      console.log(`· ${site.name}: already queued`);
      continue;
    }
    // Left half-created by an interrupted queue: start it again.
    if (previous) await db.from("projects").delete().eq("id", previous.id);
    const project = await createProject(session, {
      name: PREFIX + site.name,
      description: site.description,
      industry: "",
      target_market: "Global",
      target_audience: "General web users",
      problem_statement: "",
      product_stage: "launched",
      research_language: "en",
      research_objectives: ["Check whether visitors can complete common tasks"],
    });
    const note = "Public website published for test-automation practice (or our own site).";
    try {
      await setTestTarget(session, project.id, { test_url: site.url, test_allowed_domains: site.domains, test_authorization_note: note });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.log(`✗ ${site.name}: setup refused: ${reason}`);
      await db.from("projects").update({ description: `${site.description}\nSETUP REFUSED: ${reason}` }).eq("id", project.id);
      if (!values["bypass-preflight"]) continue;
      await admin
        .from("projects")
        .update({ test_url: site.url, test_allowed_domains: site.domains, test_authorized_at: new Date().toISOString(), test_authorization_note: note })
        .eq("id", project.id);
    }
    const personas = await createPersonas(session, project.id, BROWSER_PERSONAS, "manual");
    const experiment = await createExperiment(session, {
      project_id: project.id,
      name: "Common tasks",
      type: "usability_test",
      objective: "Find out whether visitors can complete common tasks on this site.",
      hypothesis: "",
      additional_context: "",
      evaluation_criteria: [],
      questions: site.tasks.map((t) => t.text),
      success_criteria: site.tasks.map((t) => t.criteria),
      max_steps_per_task: 12,
      use_test_session: false,
      test_session_id: null,
      participant_ids: personas.map((p) => p.id),
    });
    // Each account may run only a few simulations at once; wait for a free slot.
    for (;;) {
      try {
        const run = await createRun(session, experiment.id);
        console.log(`▶ ${site.name}: queued run ${run.id}`);
        break;
      } catch (err) {
        if (err instanceof InputError) {
          console.log(`✗ ${site.name}: run refused: ${err.message}`);
          break;
        }
        if (!(err instanceof LimitError)) throw err;
        await new Promise((r) => setTimeout(r, 30_000));
      }
    }
  }
}

if (values["auto-approve"]) {
  for (;;) {
    const { data: active } = await db
      .from("simulation_runs")
      .select("id, projects!inner(name)")
      .like("projects.name", `${PREFIX}%`)
      .in("status", ["queued", "running", "analyzing"]);
    if (!active?.length) break;
    const { data: waiting } = await db
      .from("simulation_responses")
      .select("id, pending_approval")
      .in("run_id", active.map((r) => r.id))
      .not("pending_approval", "is", null)
      .is("approval_decision", null);
    for (const w of waiting ?? []) {
      await db.from("simulation_responses").update({ approval_decision: "approved" }).eq("id", w.id);
      console.log(`✓ approved: ${(w.pending_approval as { description?: string }).description ?? w.id}`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

if (values.report) {
  const { data: projects } = await db.from("projects").select("id, name").like("name", `${PREFIX}%`).order("created_at");
  const rows: string[] = [];
  const out: unknown[] = [];
  for (const project of projects ?? []) {
    const site = SITES.find((s) => PREFIX + s.name === project.name);
    const { data: runs } = await db
      .from("simulation_runs")
      .select("id, status, analysis_status, analysis_error, error, started_at, finished_at")
      .eq("project_id", project.id)
      .order("run_number", { ascending: false })
      .limit(1);
    const run = runs?.[0];
    const { data: info } = await db.from("projects").select("description").eq("id", project.id).single();
    const refused = info?.description.match(/SETUP REFUSED: (.*)/)?.[1];
    if (!run) {
      rows.push(`## ${site?.name ?? project.name}\nsetup refused, not run: ${refused ?? "unknown"}`);
      out.push({ site, refused, run: null });
      continue;
    }
    const { data: responses } = await db
      .from("simulation_responses")
      .select("id, question_position, task_outcome, steps_taken, reasoning, concerns, persona_snapshot_id")
      .eq("run_id", run.id);
    const { data: steps } = await db.from("browser_steps").select("response_id, outcome, error").eq("run_id", run.id);
    const { data: report } = await db.from("research_reports").select("sections").eq("run_id", run.id).maybeSingle();
    const issues = (report?.sections as { ux_issues?: { severity: string; category: string; title: string; testers: number }[] } | null)?.ux_issues ?? [];
    out.push({ site, refused, run, responses, issues, stepErrors: (steps ?? []).filter((x) => x.outcome !== "success").length });
    const done = (responses ?? []).filter((r) => r.task_outcome === "completed").length;
    const minutes = run.started_at && run.finished_at ? Math.round((Date.parse(run.finished_at) - Date.parse(run.started_at)) / 60000) : null;
    const perTask = (site?.tasks ?? []).map((t, i) => {
      const tries = (responses ?? []).filter((r) => r.question_position === i);
      return `T${i + 1} ${tries.filter((r) => r.task_outcome === "completed").length}/${tries.length}`;
    });
    const errors = (steps ?? []).filter((s) => s.outcome !== "success" && s.outcome !== "awaiting_approval");
    const errorKinds = [...new Set(errors.map((s) => `${s.outcome}: ${(s.error ?? "").slice(0, 70)}`))].slice(0, 4);
    rows.push(
      [
        `## ${site?.name ?? project.name}`,
        refused ? `setup refused by the app (run anyway with the pre-check skipped): ${refused}` : "",
        `run ${run.status}${run.analysis_status ? `, analysis ${run.analysis_status}` : ""}${run.error ? ` (${run.error})` : ""}${run.analysis_error ? ` (${run.analysis_error})` : ""}${minutes !== null ? `, ${minutes} min` : ""}`,
        `completed ${done}/${(responses ?? []).length}: ${perTask.join(" · ")}`,
        `step errors: ${errors.length}${errorKinds.length ? `\n  - ${errorKinds.join("\n  - ")}` : ""}`,
        `issues (${issues.length}):${issues.map((i) => `\n  - [${i.severity}/${i.category}, ${i.testers} testers] ${i.title}`).join("")}`,
        site?.knownBugs ? `known bugs: ${site.knownBugs.join("; ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  console.log(rows.join("\n\n"));
  if (values.json) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(values.json, JSON.stringify(out, null, 2));
  }
}
process.exit(0);
