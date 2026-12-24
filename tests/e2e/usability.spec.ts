import { expect, test } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

/*
 * Usability test end to end: authorize a website, create a usability
 * experiment, and let the browser worker (mock planner) use the fixture site at
 * localhost:4173 in real Chromium. A risky "Delete account" click must wait for
 * a human decision; we deny it and check it was never executed.
 */
test("usability test: authorized site → browser worker → approval → evidence-linked findings", async ({ page }) => {
  await signUpAndConfirm(page, `ux-${Date.now()}@example.test`, "correct-horse-45");

  // Project with an authorized test website. Cloud metadata addresses are refused.
  await page.getByRole("link", { name: "New research project" }).click();
  await page.getByLabel("Project name").fill("Acme Invoices UX");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Acme Invoices UX" })).toBeVisible();
  const projectUrl = page.url();

  await page.getByRole("button", { name: "Set test website" }).click();
  await page.getByLabel("Start URL").fill("http://169.254.169.254/latest/meta-data/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText(/Cloud metadata endpoints are blocked/)).toBeVisible();
  await page.getByLabel("Start URL").fill("http://localhost:4173/");
  await page.getByLabel(/^Allowed domains/).fill("localhost");
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText("Authorization confirmed")).toBeVisible();

  // One synthetic participant.
  await page.goto(`/synthetic-users?project=${projectUrl.split("/").pop()}`);
  await page.getByRole("button", { name: "Generate with AI" }).first().click();
  await page.getByLabel("Target audience").fill("Freelancers");
  await page.getByLabel("Number of personas").fill("1");
  await page.getByRole("button", { name: "Generate 1 persona" }).click();
  await page.getByRole("button", { name: "Save 1 profile" }).click();
  // Wait for the save itself; the draft card in the dialog shows the same name.
  await expect(page.getByText("Saved 1 synthetic user")).toBeVisible();

  // Usability experiment: the two template tasks plus a risky one.
  await page.goto(projectUrl);
  await page.getByRole("link", { name: "New experiment" }).click();
  await page.getByLabel("Experiment name").fill("Acme first visit");
  await page.getByLabel("Experiment type").selectOption("usability_test");
  await expect(page.getByLabel("Completion condition 1")).toHaveValue(/plan prices/);
  await page.getByRole("button", { name: "Add task" }).click();
  await page.getByRole("textbox", { name: "Task 3" }).fill("Delete your account.");
  await page.getByLabel("Completion condition 3").fill("The site confirms that the account was deleted.");
  await expect(page.getByText("3 task attempts in a real browser")).toBeVisible();
  await page.getByRole("button", { name: "Save and start simulation" }).click();

  // The worker runs the tasks; the delete click waits for approval, which we deny.
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.getByText(/Approval needed: Click button "Delete account"/)).toBeVisible({ timeout: 90_000 });
  // The live tile can be enlarged; the enlarged view shows the same live details.
  await page.getByRole("button", { name: /^Enlarge .*'s screen$/ }).click();
  const enlarged = page.getByRole("dialog", { name: /'s screen$/ });
  await expect(enlarged.getByText(/Approval needed: Click button "Delete account"/)).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: "test-results/live-enlarged.png" });
  await enlarged.getByRole("button", { name: "Close" }).click();
  await expect(enlarged).toBeHidden();
  await page.getByRole("button", { name: "Deny" }).click();
  await expect(page.getByRole("link", { name: "View report" })).toBeVisible({ timeout: 90_000 });

  // Task outcomes and the recorded evidence.
  await page.getByRole("tab", { name: /Task attempts \(3\/3\)/ }).click();
  const attempts = page.locator('[id^="response-"]');
  await expect(attempts.nth(0).getByText("Completed", { exact: true })).toBeVisible();
  await expect(attempts.nth(1).getByText("Completed", { exact: true })).toBeVisible();
  await expect(attempts.nth(2).getByText("Gave up", { exact: true })).toBeVisible();
  await attempts.nth(2).getByText(/Recorded steps/).click();
  await expect(attempts.nth(2).getByText(/· denied/)).toBeVisible();
  await expect(attempts.nth(2).getByText("Denied by a human reviewer", { exact: true })).toBeVisible();
  await expect(attempts.nth(2).getByRole("button", { name: /Screenshot of step 1/ })).toBeVisible();
  // The password typed during sign-up is never stored in clear text.
  await attempts.nth(1).getByText(/Recorded steps/).click();
  await expect(attempts.nth(1).getByText(/“•+”/)).toBeVisible();

  // Findings cite the task attempts; the failed task is flagged by the rules.
  await page.getByRole("tab", { name: /Findings/ }).click();
  await expect(page.getByText("Q3 task not completed by 1 of 1 participants")).toBeVisible();
  await page.getByRole("button", { name: /Mock Persona Aria · Task 3/ }).first().click();
  await expect(page.getByRole("dialog").getByText("Recorded task attempt")).toBeVisible();
  await page.keyboard.press("Escape");

  // The report explains that agents are not real users.
  await page.getByRole("link", { name: "View report" }).click();
  await expect(page.getByText("2 of 3").first()).toBeVisible(); // tasks completed, on the overview
  // The overview leads with the usability issues, most severe first, and what worked.
  await expect(page.getByText("Top issues")).toBeVisible();
  await expect(page.getByText("What worked")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ux-overview.png`, fullPage: true });
  await page.getByRole("link", { name: /Task 3 could not be completed/ }).click();
  const issue = page.locator("#issue-1");
  await expect(issue).toBeVisible();
  await expect(issue.getByText("Blocker")).toBeVisible();
  await expect(issue.getByText("1 of 1 testers")).toBeVisible();
  await expect(issue.getByText("Suggested fix")).toBeVisible();
  await expect(issue.getByRole("button", { name: "Add to Decision Center" })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ux-issues.png`, fullPage: true });
  // Evidence steps open the recorded attempt at that step.
  await issue.getByRole("button", { name: /Mock Persona Aria · task 3 · step \d+/ }).click();
  const issueViewer = page.getByRole("dialog", { name: "Mock Persona Aria, task 3" });
  await expect(issueViewer.getByText(/screen \d+ of \d+/)).toBeVisible();
  await issueViewer.getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: /^Evidence/ }).click();
  await expect(page.getByText(/Task attempts were made by AI agents role-playing personas in a real browser/)).toBeVisible();
  // Browser results are part of the report: outcome table, paths taken and every attempt's screens.
  await page.getByRole("tab", { name: /^Tasks & paths/ }).click();
  await expect(page.getByText("2 of 3", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paths taken" })).toBeVisible();
  // Every attempt (including completed ones) has its screens, viewable step by step.
  await expect(page.getByRole("heading", { name: "Screens from every attempt" })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ux-report.png`, fullPage: true });
  await page.getByRole("button", { name: "View Mock Persona Aria's steps on task 1" }).click();
  const viewer = page.getByRole("dialog", { name: "Mock Persona Aria, task 1" });
  await expect(viewer.getByText(/screen \d+ of \d+/)).toBeVisible();
  await viewer.getByRole("button", { name: "Screen 1", exact: true }).click();
  await expect(viewer.getByText(/screen 1 of \d+/)).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ux-steps.png` });
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();
});
