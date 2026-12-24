import { expect, type Page } from "@playwright/test";

const MAILHOG = process.env.MAILHOG_URL ?? "http://localhost:8025";

interface MailHogMessage {
  Content: { Headers: Record<string, string[]>; Body: string };
}

/** Decodes a quoted-printable email body (soft line breaks and =XX escapes). */
function decodeQuotedPrintable(body: string) {
  return body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** Waits for the latest email sent to `to` and returns the first link whose URL matches `pattern`. */
export async function findEmailLink(to: string, pattern: RegExp, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILHOG}/api/v2/search?kind=to&query=${encodeURIComponent(to)}`);
    const { items } = (await res.json()) as { items: MailHogMessage[] };
    const message = items[0];
    if (message) {
      const body = decodeQuotedPrintable(message.Content.Body).replace(/&amp;/g, "&");
      const link = [...body.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).find((href) => pattern.test(href));
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No email with a matching link arrived for ${to}`);
}

/** Signs up through the UI and confirms the account via the email in MailHog. */
export async function signUpAndConfirm(page: Page, email: string, password: string, name?: string) {
  await page.goto("/signup");
  if (name) await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/I agree to the Terms of service/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`We sent a confirmation link to ${email}`)).toBeVisible();
  await page.goto(await findEmailLink(email, /\/auth\/v1\/verify/));
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}
