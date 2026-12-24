import { expect, test } from "@playwright/test";
import { findEmailLink, signUpAndConfirm } from "./mailhog";

test("signed-out visitors see the landing page at /", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Watch AI testers try your website");
  // Terms and privacy are public pages, linked from the footer.
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: "Start free", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("forgot password: email link → new password → sign in with it", async ({ page, browser }) => {
  const email = `reset-${Date.now()}@example.test`;
  await signUpAndConfirm(page, email, "old-password-42");
  await page.context().clearCookies();

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(`If an account exists for ${email}`)).toBeVisible();

  await page.goto(await findEmailLink(email, /type=recovery/));
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("new-password-42");
  await page.getByLabel("Confirm new password").fill("new-password-43");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("The passwords don’t match.")).toBeVisible();
  await page.getByLabel("Confirm new password").fill("new-password-42");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

  // The new password works in a fresh browser; the old one doesn't.
  const fresh = await browser.newPage();
  await fresh.goto("/login");
  await fresh.getByLabel("Email").fill(email);
  await fresh.getByLabel("Password").fill("old-password-42");
  await fresh.getByRole("button", { name: "Sign in" }).click();
  await expect(fresh.getByText("Invalid login credentials")).toBeVisible();
  await fresh.getByLabel("Password").fill("new-password-42");
  await fresh.getByRole("button", { name: "Sign in" }).click();
  await expect(fresh.getByRole("heading", { name: "Overview" })).toBeVisible();

  // A reset link opened in another browser can't be used (PKCE) and says so.
  await fresh.context().clearCookies();
  await fresh.goto("/forgot-password");
  await fresh.getByLabel("Email").fill(email);
  await fresh.getByRole("button", { name: "Send reset link" }).click();
  await expect(fresh.getByText(`If an account exists for ${email}`)).toBeVisible();
  const link = await findEmailLink(email, /type=recovery/);
  const other = await browser.newPage();
  await other.goto(link);
  await expect(other.getByText(/Request a new one/)).toBeVisible();
});
