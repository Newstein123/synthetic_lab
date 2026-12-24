import { expect, test } from "@playwright/test";
import { findEmailLink } from "./mailhog";

/*
 * The Japanese UI and research language: a /ja link switches the language,
 * new projects default to Japanese research, and experiment templates follow
 * the project's research language. (AI output itself is mocked in e2e.)
 */
test("Japanese: switch language, sign up, create a Japanese project and experiment", async ({ page }) => {
  const email = `ja-${Date.now()}@example.test`;

  await page.goto("/ja/signup");
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.getByLabel("名前").fill("山田 花子");
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード").fill("correct-horse-42");
  await page.getByLabel(/利用規約/).check();
  await page.getByRole("button", { name: "アカウントを作成" }).click();
  await expect(page.getByText(`${email} に確認リンクを送信しました`)).toBeVisible();
  await page.goto(await findEmailLink(email, /\/auth\/v1\/verify/));
  await expect(page.getByRole("heading", { name: "概要" })).toBeVisible();

  await page.getByRole("link", { name: "新規プロジェクト", exact: true }).click();
  await expect(page.getByLabel("リサーチの言語")).toHaveValue("ja");
  await page.getByLabel("プロジェクト名").fill("家計簿アプリ");
  await page.getByLabel("プロダクトの説明").fill("共働き世帯向けの家計簿アプリ。");
  await page.getByRole("button", { name: "プロジェクトを作成" }).click();
  await expect(page.getByRole("heading", { name: "家計簿アプリ" })).toBeVisible();

  // Templates follow the research language.
  await page.getByRole("link", { name: "新規テスト" }).first().click();
  // An interview type, in the URL so it survives the language switch below.
  await page.waitForURL(/\/experiments\/new/);
  await page.goto(`${page.url()}&type=problem_discovery`);
  await expect(page.getByText("最後にこの課題に直面したときのことを", { exact: false }).first()).toBeVisible();

  // Switching back to English changes the UI but not the project's research language.
  // In dev the Next.js dev-tools badge covers the sidebar corner, so dispatch the click directly.
  await page.getByRole("button", { name: "English" }).filter({ visible: true }).dispatchEvent("click");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("最後にこの課題に直面したときのことを", { exact: false }).first()).toBeVisible();
});
