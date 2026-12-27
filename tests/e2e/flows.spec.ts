import { expect, test, type Page } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

/*
 * Flows: usability tests run one after another, each with its own login, then summed up.
 * Step 1 (signed in) can finish; step 2 asks for something the site doesn't have, so the
 * flow stops there, step 3 never runs, and the summary says where and why it broke.
 */
test.setTimeout(240_000);

async function newTest(page: Page, projectUrl: string, opts: { name: string; task: string; done: string; login?: string; steps?: number }) {
  await page.goto(projectUrl);
  await page.getByRole("link", { name: "New usability test" }).click();
  await page.getByLabel("Experiment name").fill(opts.name);
  await page.getByRole("button", { name: /^Delete task/ }).last().click();
  await page.getByRole("textbox", { name: "Task 1" }).fill(opts.task);
  await page.getByLabel("Completion condition 1").fill(opts.done);
  if (opts.steps) await page.locator("#e-steps").fill(String(opts.steps));
  if (opts.login) {
    await page.getByLabel(/Start logged in with a saved test login/).check();
    await page.getByLabel("Login to use").selectOption({ label: opts.login });
  }
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/experiments\/[0-9a-f-]{36}$/);
}

test("flows: steps run in order with their own logins, stop where one breaks, and sum up", async ({ page }) => {
  await signUpAndConfirm(page, `flow-${Date.now()}@example.test`, "correct-horse-47");
  await page.getByRole("link", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Acme hiring flow");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Acme hiring flow" })).toBeVisible();
  const projectUrl = page.url();
  await page.getByRole("button", { name: "Set test website" }).click();
  await page.getByLabel("Start URL").fill("http://localhost:4173/");
  await page.getByLabel(/^Allowed domains/).fill("localhost");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText("Authorization confirmed")).toBeVisible();

  const state = {
    cookies: [{ name: "acme_session", value: "test-account", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
    origins: [],
  };
  await page.getByLabel("Login name").fill("Candidate");
  await page.getByLabel("Session file").setInputFiles({ name: "auth.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(state)) });
  await expect(page.getByTestId("test-login")).toHaveCount(1);

  await page.goto(`/synthetic-users?project=${projectUrl.split("/").pop()}`);
  await page.getByRole("button", { name: "Generate with AI" }).first().click();
  await page.getByLabel("Target audience").fill("Job seekers");
  await page.getByLabel("Number of personas").fill("1");
  await page.getByRole("button", { name: "Generate 1 persona" }).click();
  await page.getByRole("button", { name: "Save 1 profile" }).click();
  await expect(page.getByText("Saved 1 synthetic user")).toBeVisible();

  await newTest(page, projectUrl, {
    name: "Candidate opens account",
    task: "Open your account page.",
    done: "The account page shows that you are signed in.",
    login: "Candidate",
  });
  await newTest(page, projectUrl, { name: "Find the moon base", task: "Find the moon base page.", done: "Moon base coordinates confirmed", steps: 3 });
  await newTest(page, projectUrl, { name: "Review pricing", task: "Look at the pricing plans.", done: "Pricing plans are shown", steps: 3 });

  // The project page explains flows; the sidebar's Flows page is where they're built and found.
  await page.goto(projectUrl);
  await expect(page.getByText("Pick tests in order")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/project-flows-empty.png`, fullPage: true });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flows" }).click();
  await expect(page.getByText("No flows yet")).toBeVisible();
  await page.getByRole("link", { name: "New flow" }).first().click();
  // Only one project, so the builder opens for it directly.
  await expect(page.getByRole("link", { name: "Acme hiring flow" })).toBeVisible();
  await page.getByLabel("Flow name").fill("Hiring journey");
  await page.getByLabel("Usability test for step 1").selectOption({ label: "Candidate opens account" });
  await page.getByLabel("Usability test for step 2").selectOption({ label: "Find the moon base" });
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByLabel("Usability test for step 3").selectOption({ label: "Review pricing" });
  await expect(page.getByText("Login: Candidate")).toBeVisible();
  await expect(page.getByLabel("Stop when a step doesn't complete all its tasks")).toBeChecked();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/flow-builder.png`, fullPage: true });
  await page.getByRole("button", { name: "Save flow" }).click();
  await expect(page.getByRole("heading", { name: "Hiring journey" })).toBeVisible();
  await expect(page.getByText("This flow hasn't run yet.")).toBeVisible();

  await page.getByRole("button", { name: "Run flow" }).click();
  await expect(page).toHaveURL(/\/flow-runs\//);
  const steps = page.getByTestId("flow-step");
  await expect(steps).toHaveCount(3);
  // Step 2 waits for step 1 (shown while step 1 is still under way).
  await expect(steps.nth(0).getByText("All tasks done")).toBeVisible({ timeout: 120_000 });
  await expect(steps.nth(1).getByText("Not all tasks done")).toBeVisible({ timeout: 120_000 });
  await expect(steps.nth(2).getByText("Not run")).toBeVisible();

  // The summary: where it broke, the task, and the path across roles.
  await expect(page.getByText("Broke at step 2: Find the moon base")).toBeVisible();
  await expect(page.getByText("Task 1: Find the moon base page.")).toBeVisible();
  await expect(page.getByText("The flow stopped here, so later steps didn't run.")).toBeVisible();
  await expect(page.getByText(/^Stopped ·/)).toBeVisible();
  await expect(page.getByText(/AI testers are simulations, not real users/)).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/flow-run.png`, fullPage: true });

  // Each step keeps its own run and report, linked back to the flow.
  await steps.nth(0).getByRole("link", { name: "Open step" }).click();
  await expect(page.getByRole("link", { name: "Step 1 of a flow" })).toBeVisible();
  await page.getByRole("link", { name: "Step 1 of a flow" }).click();
  await expect(page).toHaveURL(/\/flow-runs\//);

  // The Flows page lists it with its steps as a chain and the last run's status.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flows" }).click();
  const card = page.getByTestId("flow-list").getByRole("listitem").filter({ hasText: "Hiring journey" });
  await expect(card.getByText("Stopped")).toBeVisible();
  await expect(card.getByText("Candidate opens account")).toBeVisible();
  await expect(card.getByText("Review pricing")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/flows-list.png`, fullPage: true });
  await page.goto(projectUrl);
  await expect(page.getByTestId("flow-list").getByText("Hiring journey")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/project-flows.png`, fullPage: true });

  // A usability test can start a new flow with itself as step 1.
  await page.getByRole("link", { name: "Review pricing" }).first().click();
  await page.getByRole("link", { name: "Add to a flow" }).click();
  await expect(page.getByLabel("Usability test for step 1")).toHaveValue(/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Usability test for step 1").locator("option:checked")).toHaveText("Review pricing");

  // Step 3's test run was created but never started.
  await page.goto(`/runs?project=${projectUrl.split("/").pop()}`);
  await expect(page.getByRole("row", { name: /Review pricing/ }).getByText("Cancelled")).toBeVisible();
});
