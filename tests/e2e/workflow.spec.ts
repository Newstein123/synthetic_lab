import { expect, test } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

// 1×1 transparent PNG.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/*
 * The MVP acceptance workflow, end to end, through the real UI, API, worker and
 * database. The only substitute is the AI provider: AI_PROVIDER=mock returns
 * deterministic, clearly labelled output instead of calling Gemini.
 */
test("research workflow: sign up → project → personas → experiment → simulation → report → decision", async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@example.test`;

  // 1. Sign up, confirm via the email delivered to MailHog, and land in the app.
  await signUpAndConfirm(page, email, "correct-horse-42", "E2E Researcher");

  // 2. Create a project.
  await page.getByRole("link", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("InvoicePro E2E");
  await page.getByLabel("Product description").fill("An invoicing SaaS for freelancers and small businesses.");
  await page.getByLabel("Target market").fill("Southeast Asia");
  await page.getByLabel("Target audience").fill("Freelancers and small businesses");
  await page.getByLabel("Problem statement").fill("Freelancers struggle with complicated invoicing tools.");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "InvoicePro E2E" })).toBeVisible();
  const projectUrl = page.url();

  // 3. Generate three synthetic users and save them.
  await page.getByRole("link", { name: /Testers/ }).first().click();
  await page.getByRole("button", { name: "Generate with AI" }).first().click();
  await page.getByLabel("Number of personas").fill("3");
  await page.getByRole("button", { name: "Generate 3 personas" }).click();
  await page.getByRole("button", { name: "Save 3 profiles" }).click();
  await expect(page.getByText("Saved 3 synthetic users")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mock Persona Aria" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mock Persona Chai" })).toBeVisible();

  // 4. Edit one persona; saving creates version 2.
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Occupation").fill("Freelance brand designer");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Freelance brand designer")).toBeVisible();
  await expect(page.getByText("v2")).toBeVisible();

  // 5-7. Create an experiment with the default template, all three participants, and start it.
  await page.goto(projectUrl);
  await page.getByRole("link", { name: "New test" }).click();
  await page.getByLabel("Experiment type").selectOption("problem_discovery");
  await page.getByLabel("Experiment name").fill("Freelancer invoicing discovery");
  await page.getByLabel("Research hypothesis").fill("Freelancers would switch to a simpler mobile-first tool.");
  // Keep three template questions to make the run quick.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: /^Delete question/ }).last().click();
  await expect(page.getByText("3 questions × 3 participants")).toBeVisible();

  // Save the draft, then attach a screenshot as a stimulus (S1).
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/experiments\/[0-9a-f-]{36}$/);
  await page.getByLabel(/^Image \(PNG/).setInputFiles({ name: "pricing.png", mimeType: "image/png", buffer: TINY_PNG });
  await page.getByLabel("What does this screen show?").fill("Pricing page");
  await page.getByRole("button", { name: "Add screen" }).click();
  await expect(page.getByRole("img", { name: "Pricing page" })).toBeVisible();
  // A file that only claims to be an image is rejected.
  await page.getByLabel(/^Image \(PNG/).setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await page.getByLabel("What does this screen show?").fill("Fake");
  await page.getByRole("button", { name: "Add screen" }).click();
  await expect(page.getByText("Only PNG, JPEG and WebP images are supported")).toBeVisible();

  await page.getByRole("button", { name: "Save and start simulation" }).click();

  // 8-10. Progress comes from the database; wait for simulation and analysis to finish.
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = new URL(page.url()).pathname;
  await expect(page.getByText("Mock AI").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "View report" })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();

  // 11. Findings link to their supporting responses.
  await page.getByRole("tab", { name: /Findings \(\d+\)/ }).click();
  const evidence = page.locator("article").first().getByRole("button", { name: /Mock Persona .* · Q\d/ }).first();
  await evidence.click();
  await expect(page.getByRole("dialog").getByText("Source response")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("[Mock response]")).toBeVisible();
  await page.keyboard.press("Escape");

  // Responses are stored: 9 of 9 completed, and they reference the screen they saw.
  await page.getByRole("tab", { name: /Responses \(9\/9\)/ }).click();
  await expect(page.getByText("[Mock response]").first()).toBeVisible();
  await expect(page.getByText("Reacting to screen:").first()).toBeVisible();
  await page.getByRole("tab", { name: "Configuration" }).click();
  await expect(page.getByRole("img", { name: "Pricing page" })).toBeVisible();

  // 14. Create a decision from a finding.
  await page.getByRole("tab", { name: /Findings/ }).click();
  await page.getByRole("button", { name: "Create decision" }).first().click();
  await page.getByLabel("Title").fill("Interview five real freelancers");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("1 decision linked")).toBeVisible();

  // 12-13. The report has the required sections, limitations and a validation plan.
  await page.getByRole("link", { name: "View report" }).click();
  // Overview first; details live in tabs.
  for (const tab of ["Overview", "Findings", "Customers", "Actions & validation", "Evidence & limitations", "Study setup"]) {
    await expect(page.getByRole("tab", { name: new RegExp(`^${tab.replace("&", "\\&")}`) })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top findings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What to do next" })).toBeVisible();
  await page.getByRole("tab", { name: /^Actions/ }).click();
  await expect(page.getByRole("heading", { name: "Real-world validation plan" })).toBeVisible();
  // A recommended action becomes a prefilled, finding-linked decision; the report then shows it as tracked.
  const actionsPanel = page.getByRole("tabpanel", { name: "Actions & validation" });
  const trackedBefore = await actionsPanel.getByText(/In Decision Center ·/).count();
  await actionsPanel.getByRole("button", { name: "Add to Decision Center" }).first().click();
  await expect(page.getByLabel("Title")).not.toHaveValue("");
  await expect(page.getByText(/Based on the finding/)).toBeVisible();
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(actionsPanel.getByText(/In Decision Center · Not started/)).toHaveCount(trackedBefore + 1);
  await page.getByRole("tab", { name: /^Findings/ }).click();
  await expect(page.getByRole("heading", { name: "Key findings" })).toBeVisible();
  // A finding reference opens that finding in the Evidence tab.
  await page.getByRole("tabpanel", { name: "Findings" }).locator("a[href^='#finding-']").first().click();
  await expect(page.getByRole("heading", { name: "Findings and their sources" })).toBeVisible();
  await expect(page.locator("details[open]").first()).toBeVisible();
  await page.getByRole("tab", { name: /^Evidence/ }).click();
  await expect(page.getByRole("tabpanel", { name: "Evidence & limitations" }).getByText(/treat every pattern as anecdotal/)).toBeVisible();
  await page.getByRole("tab", { name: "Study setup" }).click();
  await expect(page.getByRole("heading", { name: "Screens shown to participants" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Pricing page" })).toBeVisible();

  // 15. Revisit later: everything is persisted.
  await page.goto("/decisions");
  await expect(page.getByText("Interview five real freelancers")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Completed test runs")).toBeVisible();
  await page.goto(projectUrl);
  await expect(page.getByText("Freelancer invoicing discovery").first()).toBeVisible();

  // Another user cannot see any of it, through the API or the UI.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signUpAndConfirm(otherPage, `e2e-other-${Date.now()}@example.test`, "correct-horse-43");
  const runId = runUrl.split("/").pop();
  expect((await otherPage.request.get(`/api/runs/${runId}`)).status()).toBe(404);
  await otherPage.goto(runUrl);
  await expect(otherPage.getByRole("heading", { name: "Not found" })).toBeVisible();
  await otherPage.goto("/projects");
  await expect(otherPage.getByText("InvoicePro E2E")).toHaveCount(0);
  await other.close();
});

test("unconfirmed accounts cannot sign in", async ({ page }) => {
  const email = `e2e-unconfirmed-${Date.now()}@example.test`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-44");
  await page.getByLabel(/I agree to the Terms of service/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`We sent a confirmation link to ${email}`)).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-44");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email not confirmed")).toBeVisible();
});

test("unauthenticated visitors are redirected and API calls are rejected", async ({ page, request }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects/);
  const res = await request.post("/api/projects", { data: { name: "x" } });
  expect(res.status()).toBe(401);
});
