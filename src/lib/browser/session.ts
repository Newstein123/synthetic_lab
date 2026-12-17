import type { Browser, BrowserContext, Page, Route } from "playwright";
import { config } from "@/lib/config";
import { checkUrl } from "@/lib/security/url-guard";

let browserPromise: Promise<Browser> | null = null;

/** Shared headless Chromium; isolation comes from one BrowserContext per session. */
export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = (async () => {
      const { chromium } = await import("playwright");
      const browser = await chromium.launch({
        headless: true,
        args: [
          "--disable-dev-shm-usage",
          "--disable-extensions",
          "--no-first-run",
          // Navigations are fulfilled by our guard (to validate redirects), which makes Chrome's
          // local-network heuristic treat pages as public and block same-site requests.
          // Every HTTP request and WebSocket still passes our own, stricter network guard.
          "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights",
        ],
      });
      browser.on("disconnected", () => {
        browserPromise = null;
      });
      return browser;
    })().catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export interface SecurityEvent {
  at: string;
  kind: "blocked_request" | "blocked_navigation" | "blocked_redirect" | "popup_closed" | "dialog_dismissed" | "download_blocked" | "upload_blocked";
  detail: string;
}

const BLOCK_PAGE = (reason: string) => `<!doctype html><html><head><title>Blocked by SyntheticLab</title></head>
<body style="font-family:system-ui;padding:40px"><h1>Navigation blocked</h1>
<p>SyntheticLab's safety policy blocked this page: ${reason.replace(/[<>&]/g, "")}</p></body></html>`;

/**
 * An isolated, policy-enforced browser context for one synthetic user.
 * Every request passes the URL guard; top-level navigations and redirects
 * must stay inside the application's authorized domains.
 */
export class GuardedSession {
  readonly events: SecurityEvent[] = [];
  private constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    private readonly allowedDomains: string[],
  ) {}

  static async create(allowedDomains: string[]) {
    const browser = await getBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: false,
      serviceWorkers: "block",
      permissions: [],
      locale: "en-US",
      extraHTTPHeaders: { "X-SyntheticLab-Test": "1" },
    });
    context.setDefaultTimeout(config.limits.actionTimeoutMs);
    context.setDefaultNavigationTimeout(config.limits.navigationTimeoutMs);
    const page = await context.newPage();
    const session = new GuardedSession(context, page, allowedDomains);
    await session.install();
    return session;
  }

  private log(kind: SecurityEvent["kind"], detail: string) {
    this.events.push({ at: new Date().toISOString(), kind, detail });
  }

  private async install() {
    // Transpilers may wrap functions passed to page.evaluate with a __name helper.
    await this.context.addInitScript("globalThis.__name = globalThis.__name || ((f) => f);");
    await this.context.route("**/*", (route) => this.guardRoute(route));
    await this.context.routeWebSocket(/.*/, async (ws) => {
      const verdict = await checkUrl(ws.url().replace(/^ws/, "http"));
      if (!verdict.ok) {
        this.log("blocked_request", `${ws.url()} — ${verdict.reason}`);
        return ws.close({ code: 1008, reason: "Blocked by SyntheticLab policy" });
      }
      ws.connectToServer();
    });

    this.context.on("page", async (p) => {
      if (p === this.page) return;
      this.log("popup_closed", p.url() || "new window");
      await p.close().catch(() => {});
    });
    this.page.on("dialog", async (dialog) => {
      // Confirm/prompt dialogs are dismissed: the safe default for unattended runs.
      this.log("dialog_dismissed", `${dialog.type()}: ${dialog.message().slice(0, 200)}`);
      await dialog.dismiss().catch(() => {});
    });
    this.page.on("download", async (download) => {
      this.log("download_blocked", download.suggestedFilename());
      await download.cancel().catch(() => {});
    });
    this.page.on("filechooser", () => this.log("upload_blocked", "File chooser opened; uploads are disabled"));
  }

  private async guardRoute(route: Route) {
    const request = route.request();
    const url = request.url();
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("about:")) return route.continue();

    let isTopLevel = false;
    try {
      isTopLevel = request.isNavigationRequest() && request.frame().parentFrame() === null;
    } catch {
      isTopLevel = false;
    }

    const verdict = await checkUrl(url, isTopLevel ? { allowedDomains: this.allowedDomains } : {});
    if (!verdict.ok) {
      this.log(isTopLevel ? "blocked_navigation" : "blocked_request", `${url} — ${verdict.reason}`);
      return isTopLevel
        ? route.fulfill({ status: 403, contentType: "text/html", body: BLOCK_PAGE(verdict.reason) })
        : route.abort("blockedbyclient");
    }
    if (!isTopLevel) return route.continue();

    // Fetch navigations ourselves without following redirects, so every hop is validated.
    try {
      const response = await route.fetch({ maxRedirects: 0, timeout: config.limits.navigationTimeoutMs });
      const location = response.headers()["location"];
      if (response.status() >= 300 && response.status() < 400 && location) {
        const target = new URL(location, url).toString();
        const hop = await checkUrl(target, { allowedDomains: this.allowedDomains });
        if (!hop.ok) {
          this.log("blocked_redirect", `${url} → ${target} — ${hop.reason}`);
          return route.fulfill({ status: 403, contentType: "text/html", body: BLOCK_PAGE(hop.reason) });
        }
      }
      return route.fulfill({ response });
    } catch {
      return route.abort("failed").catch(() => {});
    }
  }

  async goto(url: string) {
    const verdict = await checkUrl(url, { allowedDomains: this.allowedDomains });
    if (!verdict.ok) throw new Error(`Navigation blocked: ${verdict.reason}`);
    return this.page.goto(verdict.url.toString(), { waitUntil: "load" });
  }

  /**
   * Lets the page settle after an action without waiting forever: full load,
   * an optional client-side route change, network idle, then a quiet DOM.
   */
  async settle(opts: { expectNavigationFrom?: string } = {}) {
    // "load" (not just DOMContentLoaded) so client-rendered apps have hydrated before the next action.
    await this.page.waitForLoadState("load", { timeout: config.limits.navigationTimeoutMs }).catch(() => {});
    if (opts.expectNavigationFrom) {
      const from = opts.expectNavigationFrom;
      await this.page.waitForURL((u) => u.toString() !== from, { timeout: 1500 }).catch(() => {});
      await this.page.waitForLoadState("load", { timeout: config.limits.navigationTimeoutMs }).catch(() => {});
    }
    await this.page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
    await this.page
      .evaluate(
        ({ quietMs, maxMs }) =>
          new Promise<void>((resolve) => {
            let timer = setTimeout(done, quietMs);
            const cap = setTimeout(done, maxMs);
            const observer = new MutationObserver(() => {
              clearTimeout(timer);
              timer = setTimeout(done, quietMs);
            });
            observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
            function done() {
              observer.disconnect();
              clearTimeout(timer);
              clearTimeout(cap);
              resolve();
            }
          }),
        { quietMs: 400, maxMs: 4000 },
      )
      .catch(() => {});
  }

  async close() {
    await this.context.close().catch(() => {});
  }
}
