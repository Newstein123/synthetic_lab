import { expect, test } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

/*
 * Link check: the worker crawls the fixture site from links.html and reports a missing page,
 * a broken link one level deeper, a missing image and a dead link to another site; it lists
 * every working link too, the two-hop redirect, and never opens the sign-out link.
 */
test.setTimeout(180_000);

test("link check: crawls the site and reports broken links with where they were found", async ({ page }) => {
  await signUpAndConfirm(page, `links-${Date.now()}@example.test`, "correct-horse-47");
  await page.getByRole("link", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Acme learning");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Acme learning" })).toBeVisible();
  const projectUrl = page.url();
  await expect(page.getByText("Set the project's test website first, on the project page.")).toBeVisible();

  await page.getByRole("button", { name: "Set test website" }).click();
  await page.getByLabel("Start URL").fill("http://localhost:4173/");
  await page.getByLabel(/^Allowed domains/).fill("localhost");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText("Authorization confirmed")).toBeVisible();

  // From the sidebar: only one project has a website, so the form opens for it directly.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Link checks" }).click();
  await expect(page.getByText("No link checks yet")).toBeVisible();
  await page.getByRole("link", { name: "Check links" }).first().click();
  await expect(page.getByLabel("Start page")).toHaveValue("http://localhost:4173/");

  // A start page off the allowed domains is refused.
  await page.getByLabel("Start page").fill("https://example.com/");
  await page.getByRole("button", { name: "Start link check" }).click();
  await expect(page.getByText(/The start address can't be used/)).toBeVisible();

  await page.getByLabel("Start page").fill("http://localhost:4173/links.html");
  await page.getByLabel("Pages to open").selectOption("50");
  await page.getByRole("button", { name: "Start link check" }).click();
  await expect(page).toHaveURL(/\/link-checks\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Finished").filter({ visible: true })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("Checked every page it could reach.")).toBeVisible();

  // One table of every link: it opens on the broken ones.
  const table = page.getByTestId("link-table");
  const row = (url: string) => table.getByRole("row").filter({ hasText: url });
  await expect(page.getByRole("button", { name: /^Broken \d+/ })).toHaveAttribute("aria-pressed", "true");
  await expect(row("old-course.html")).toContainText("Not found (404)");
  await expect(row("old-course.html")).toContainText("“Old course page”");
  await expect(row("old-course.html").getByRole("link", { name: /old-course\.html/ })).toHaveAttribute("target", "_blank");
  await expect(row("lesson-2.html")).toContainText("/docs.html");
  await expect(row("missing-diagram.png")).toContainText("Image");
  await expect(row("127.0.0.1:9")).toContainText("Can't connect");
  await expect(table.locator("tr[data-state=ok]")).toHaveCount(0);

  // Working links are listed too, green, and still clickable.
  await page.getByRole("button", { name: /^Working \d+/ }).click();
  await expect(row("“Pricing”")).toContainText("Working (200)");
  await expect(row("/moved")).toContainText("Ends at http://localhost:4173/pricing.html");
  await expect(table.locator("tr[data-state=broken]")).toHaveCount(0);

  // Skipped links are shown but not clickable.
  await page.getByRole("button", { name: /^Skipped \d+/ }).click();
  await expect(row("logout")).toContainText("could sign out or change data");
  await expect(row("logout").getByRole("link", { name: /logout/ })).toHaveCount(0);

  // Search across all links.
  await page.getByRole("button", { name: /^All \d+/ }).click();
  await page.getByLabel("Search links, pages or link text").fill("old course");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Search links, pages or link text").fill("");

  await page.getByText("Redirect chains (1)").click();
  await expect(page.getByText("→ http://localhost:4173/pricing.html")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV (all links)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^link-check-1-links\.csv$/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/link-check.png`, fullPage: true });

  // As a saved login, pages behind sign-in are checked too (the account page links to a missing page).
  await page.goto(projectUrl);
  const state = {
    cookies: [{ name: "acme_session", value: "test-account", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
    origins: [],
  };
  await page.getByLabel("Login name").fill("Learner");
  await page.getByLabel("Session file").setInputFiles({ name: "auth.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(state)) });
  await expect(page.getByTestId("test-login")).toHaveCount(1);
  await page.getByRole("link", { name: "Check links" }).click();
  await page.getByLabel("Start page").fill("http://localhost:4173/account.html");
  await page.getByLabel("Check as").selectOption({ label: "Saved login: Learner" });
  await page.getByRole("button", { name: "Start link check" }).click();
  await expect(page.getByText("Finished").filter({ visible: true })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(/Checked as saved login “Learner”/)).toBeVisible();
  const certificates = page.getByTestId("link-table").getByRole("row").filter({ hasText: "certificates.html" });
  await expect(certificates).toContainText("“Your certificates”");
  await expect(certificates).toContainText("Checked while signed in");

  // The project page shows the latest checks with their broken count.
  await page.goto(projectUrl);
  await expect(page.getByTestId("link-check-list").getByText("4 broken")).toBeVisible();
  await expect(page.getByTestId("link-check-list").getByText("Link check #2")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/project-link-checks.png`, fullPage: true });
});
