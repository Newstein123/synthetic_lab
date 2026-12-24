import { expect, test } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

/*
 * A new account can load the labelled demo projects and open a finished usability
 * report: a recorded copy of a real run, with issues, screenshots and replays.
 */
test("demo: recorded usability test with issues, screenshots and replay", async ({ page }) => {
  await signUpAndConfirm(page, `demo-${Date.now()}@example.test`, "correct-horse-45");
  await page.getByRole("button", { name: "Load demo projects" }).click();
  await expect(page.getByRole("heading", { name: "Sauce Demo shop" })).toBeVisible();
  await expect(page.getByText(/This demo project was loaded with example results/)).toBeVisible();

  await page.goto("/reports");
  await page.getByRole("link", { name: /Shopping journey: problem account/ }).first().click();
  await expect(page.getByText(/Demo: a recorded copy of a real SyntheticLab report from a test on saucedemo.com/)).toBeVisible();
  await expect(page.getByText("Top issues")).toBeVisible();

  await page.getByRole("tab", { name: /^Issues/ }).click();
  const issue = page.locator("#issue-1");
  await expect(issue.getByText("Blocker")).toBeVisible();
  await expect(issue.getByRole("img")).toBeVisible();
  await issue.getByRole("button", { name: /· task \d+/ }).first().click();
  const viewer = page.getByRole("dialog");
  await expect(viewer.getByText(/screen \d+ of \d+/)).toBeVisible();
  // Screenshots are the recording's static files.
  const src = await viewer.getByRole("img").first().getAttribute("src");
  expect(src).toMatch(/^\/demo\/sauce-demo\/.+\.jpg$/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/demo-replay.png` });
  await viewer.getByRole("button", { name: "Close" }).click();

  // The interview demo is loaded too.
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /InvoicePro/ }).first()).toBeVisible();
});
