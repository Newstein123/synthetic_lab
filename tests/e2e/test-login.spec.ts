import { expect, test } from "@playwright/test";
import { signUpAndConfirm } from "./mailhog";

/*
 * Saved test login: the worker's hidden browser is shown in the app and signed in from
 * there, a session file can be uploaded (only the site's cookies are kept), and a usability
 * test that starts logged in reaches a page that requires login. The fixture's login
 * button stands in for a social login provider.
 */
test("saved test login: record request, upload, and a logged-in usability test", async ({ page }) => {
  await signUpAndConfirm(page, `login-${Date.now()}@example.test`, "correct-horse-46");
  await page.getByRole("link", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Acme logged-in UX");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Acme logged-in UX" })).toBeVisible();
  const projectUrl = page.url();
  await page.getByRole("button", { name: "Set test website" }).click();
  await page.getByLabel("Start URL").fill("http://localhost:4173/");
  await page.getByLabel(/^Allowed domains/).fill("localhost");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText("Authorization confirmed")).toBeVisible();

  // Recording: the worker's hidden browser is shown here and driven from the page.
  await page.getByRole("button", { name: "Record test login" }).click();
  const live = page.getByRole("dialog", { name: "Sign in to your test site" });
  await expect(live.getByRole("img", { name: "Live view of your test site" })).toBeVisible({ timeout: 30_000 });
  // Saving before signing in is refused.
  await live.getByRole("button", { name: "I'm signed in: save session" }).click();
  await expect(live.getByText("No login cookies for localhost yet. Finish signing in, then save again.")).toBeVisible({ timeout: 15_000 });
  // Keyboard input reaches the hidden browser: Home → My account → log in → "Continue with Acme ID".
  const press = async (key: "Tab" | "Enter", times = 1) => {
    for (let i = 0; i < times; i++) await live.getByRole("button", { name: key, exact: true }).click();
  };
  await press("Tab", 4);
  await press("Enter");
  await expect(live.getByText(/\/account\.html$/)).toBeVisible({ timeout: 15_000 });
  await press("Tab", 2);
  await press("Enter");
  await expect(live.getByText(/\/login\.html$/)).toBeVisible({ timeout: 15_000 });
  await press("Tab", 2);
  await press("Enter");
  await expect(live.getByText(/\/account\.html$/)).toBeVisible({ timeout: 15_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/live-login.png` });
  await live.getByRole("button", { name: "I'm signed in: save session" }).click();
  await expect(page.getByText(/Active · 1 cookie for localhost/)).toBeVisible({ timeout: 15_000 });
  // The saved login is checked automatically. The fixture's home page is the same signed in or
  // out, so the honest answer is "Couldn't tell", with the screenshot to look at.
  await expect(page.getByText("Couldn't tell")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/looks the same with and without the saved login/)).toBeVisible();
  await page.getByText("Show what a tester sees").click();
  await expect(page.getByRole("img", { name: "Your website as a tester sees it with the saved login" })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/login-check.png`, fullPage: true });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Saved test login deleted")).toBeVisible();

  // Upload: identity-provider cookies are dropped, the site's cookie is kept.
  const state = {
    cookies: [
      { name: "acme_session", value: "test-account", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" },
      { name: "SID", value: "google", domain: ".google.com", path: "/", expires: -1, httpOnly: true, secure: true, sameSite: "None" },
    ],
    origins: [],
  };
  await page.getByLabel("Session file").setInputFiles({ name: "auth.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(state)) });
  await expect(page.getByText(/Active · 1 cookie for localhost/)).toBeVisible();

  // One participant, one task behind the login.
  await page.goto(`/synthetic-users?project=${projectUrl.split("/").pop()}`);
  await page.getByRole("button", { name: "Generate with AI" }).first().click();
  await page.getByLabel("Target audience").fill("Freelancers");
  await page.getByLabel("Number of personas").fill("1");
  await page.getByRole("button", { name: "Generate 1 persona" }).click();
  await page.getByRole("button", { name: "Save 1 profile" }).click();
  // Wait for the save itself; the draft card in the dialog shows the same name.
  await expect(page.getByText("Saved 1 synthetic user")).toBeVisible();

  await page.goto(projectUrl);
  await page.getByRole("link", { name: "New usability test" }).click();
  await page.getByLabel("Experiment name").fill("Account area");
  await page.getByRole("button", { name: /^Delete task/ }).last().click();
  await page.getByRole("textbox", { name: "Task 1" }).fill("Open your account page.");
  await page.getByLabel("Completion condition 1").fill("The account page shows that you are signed in.");
  await page.getByLabel(/Start logged in with the saved test login/).check();
  await page.getByRole("button", { name: "Save and start test" }).click();

  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.getByRole("link", { name: "View report" })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("tab", { name: /Task attempts \(1\/1\)/ }).click();
  const attempt = page.locator('[id^="response-"]').first();
  await expect(attempt.getByText("Completed", { exact: true })).toBeVisible();
  // Went straight to the account page: no login page on the way.
  await expect(attempt.getByText("Pages visited: / → /account.html")).toBeVisible();
});
