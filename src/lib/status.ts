import { existsSync } from "node:fs";
import { config } from "@/lib/config";
import { getStore } from "@/lib/db";

export interface IntegrationStatus {
  gemini: { configured: boolean; model: string };
  playwright: { available: boolean; detail: string };
  database: { kind: "json" | "supabase" };
  allowLocalTargets: boolean;
  /** True when live runs can execute (Gemini + Playwright). Otherwise the UI shows demo mode. */
  liveRunsAvailable: boolean;
}

let playwrightCache: { available: boolean; detail: string } | null = null;

async function checkPlaywright() {
  if (playwrightCache) return playwrightCache;
  try {
    const { chromium } = await import("playwright");
    const path = chromium.executablePath();
    playwrightCache = existsSync(path)
      ? { available: true, detail: "Chromium installed" }
      : { available: false, detail: "Chromium not installed — run `npx playwright install chromium`" };
  } catch (err) {
    playwrightCache = { available: false, detail: `Playwright unavailable: ${(err as Error).message}` };
  }
  return playwrightCache;
}

export async function getIntegrationStatus(): Promise<IntegrationStatus> {
  const playwright = await checkPlaywright();
  const geminiConfigured = Boolean(config.geminiApiKey);
  return {
    gemini: { configured: geminiConfigured, model: config.geminiModel },
    playwright,
    database: { kind: getStore().kind },
    allowLocalTargets: config.allowLocalTargets,
    liveRunsAvailable: geminiConfigured && playwright.available,
  };
}
