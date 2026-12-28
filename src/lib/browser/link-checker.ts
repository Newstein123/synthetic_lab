import "server-only";
import type { APIRequestContext, Request as PwRequest, Response as PwResponse } from "playwright";
import type { Tables } from "@/lib/db/database.types";
import { checkUrl, hostMatchesDomains } from "@/lib/security/url-guard";
import { adminClient } from "@/lib/supabase/admin";
import { loadTestSession } from "./login-recorder";
import {
  addFoundOn,
  buildResults,
  isNonHttpLink,
  isUnsafeLink,
  judgeStatus,
  kindForResource,
  MAX_LIST,
  normalizeLink,
  parseSitemap,
  problemForError,
  problemForStatus,
  type FoundOn,
  type LinkKind,
  type LinkProblem,
  type LinkStatus,
  type LinkTarget,
  type SkippedLink,
} from "./link-utils";
import { GuardedSession } from "./session";

/*
 * Link check: crawls the project's authorized website like a visitor would and reports broken
 * links, missing images/scripts/styles and long redirect chains. No AI is involved.
 *
 * - Pages on the project's allowed domains are opened in the guarded browser (so client-rendered
 *   links are found, and a saved test login's cookies apply); links to other sites are only
 *   checked (HEAD, then GET), never crawled.
 * - Every request and every redirect hop passes the URL guard (no private IPs or metadata hosts).
 * - Forms are never submitted; links that would sign out or change data are skipped.
 * - Limits: max_pages opened, a time limit, a pace between page loads, capped external checks.
 */

const TIME_LIMIT_MS = Number(process.env.SYNTHETICLAB_LINK_CHECK_MINUTES ?? 10) * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const PAGE_GAP_MS = Number(process.env.SYNTHETICLAB_LINK_CHECK_GAP_MS ?? 300);
const MAX_REDIRECTS = 5;
const MAX_LINKS_PER_PAGE = 1000;
const MAX_EXTERNAL = 400;
const EXTERNAL_CONCURRENCY = 4;

type Status = LinkStatus;
type Target = LinkTarget;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errText = (err: unknown) => (err instanceof Error ? err.message.split("\n")[0] : String(err)).slice(0, 200);

export async function runLinkCheck(row: Tables<"link_checks">, workerId: string) {
  const a = adminClient();
  const update = (fields: Partial<Tables<"link_checks">>) => a.from("link_checks").update(fields).eq("id", row.id).eq("claimed_by", workerId);
  const fail = (error: string) => update({ status: "failed", error, finished_at: new Date().toISOString() });

  if (row.cancel_requested) {
    await update({ status: "cancelled", stop_reason: "cancelled", finished_at: new Date().toISOString() });
    return;
  }
  const { data: project } = await a
    .from("projects")
    .select("test_url, test_allowed_domains, test_authorized_at, test_access_token")
    .eq("id", row.project_id)
    .eq("owner_id", row.owner_id)
    .single();
  if (!project?.test_url || !project.test_authorized_at || !project.test_allowed_domains.length) {
    await fail("Set the project's authorized test website first.");
    return;
  }
  const allowed = project.test_allowed_domains;
  // Re-checked here: the start URL must be on the project's own, authorized domains.
  const start = await checkUrl(row.start_url, { allowedDomains: allowed });
  if (!start.ok) {
    await fail(`The start address can't be checked: ${start.reason}`);
    return;
  }

  let state;
  try {
    state = row.session_id ? await loadTestSession({ loginId: row.session_id }, row.owner_id) : undefined;
  } catch (err) {
    await fail(errText(err));
    return;
  }

  const token = project.test_access_token ?? null;
  const internal = (url: string) => {
    try {
      return hostMatchesDomains(new URL(url).hostname, allowed);
    } catch {
      return false;
    }
  };
  const session = await GuardedSession.create(allowed, { storageState: state, accessToken: token });
  const { request } = await import("playwright");
  // Other sites get a plain client: no test-login cookies, no access header.
  const external = await request.newContext({ timeout: REQUEST_TIMEOUT_MS });
  const startedAt = Date.now();

  const targets = new Map<string, Target>();
  const statuses = new Map<string, Status>();
  const resources: LinkProblem[] = [];
  const skipped: SkippedLink[] = [];
  const seen = new Set<string>();
  const queue: string[] = [];
  let pages = 0;
  let stopReason: string = "done";
  let currentPage = "";

  const target = (url: string, kind: LinkKind, found?: FoundOn) => {
    let t = targets.get(url);
    if (!t) targets.set(url, (t = { kind, found_on: [] }));
    if (found) addFoundOn(t.found_on, found);
    return t;
  };
  const enqueue = (url: string) => {
    if (seen.has(url)) return;
    seen.add(url);
    queue.push(url);
  };

  /** Status of a URL, following redirects one hop at a time so every hop passes the guard. */
  async function fetchStatus(url: string, client: APIRequestContext, isInternal: boolean): Promise<Status> {
    const cached = statuses.get(url);
    if (cached) return cached;
    const chain = [url];
    let current = url;
    let result: Status | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS && !result; hop++) {
      const verdict = await checkUrl(current);
      if (!verdict.ok) {
        result = { status: null, error: `blocked: ${verdict.reason}`, chain, finalUrl: current, html: false };
        break;
      }
      const headers: Record<string, string> = {};
      if (token && internal(current)) headers["x-syntheticlab-access"] = token;
      let res: Awaited<ReturnType<APIRequestContext["fetch"]>> | null = null;
      try {
        res = await client.fetch(current, { method: "HEAD", maxRedirects: 0, timeout: REQUEST_TIMEOUT_MS, headers, failOnStatusCode: false });
        // Some servers don't answer HEAD properly; ask again with GET before calling it broken.
        if (res.status() >= 400) {
          await res.dispose();
          res = await client.fetch(current, { method: "GET", maxRedirects: 0, timeout: REQUEST_TIMEOUT_MS, headers, failOnStatusCode: false });
        }
      } catch (err) {
        result = { status: null, error: errText(err), chain, finalUrl: current, html: false };
        break;
      }
      const status = res.status();
      const location = res.headers()["location"];
      const type = res.headers()["content-type"] ?? "";
      await res.dispose().catch(() => {});
      if (status >= 300 && status < 400 && location) {
        current = new URL(location, current).toString();
        chain.push(current);
        continue;
      }
      result = { status, chain, finalUrl: current, html: /text\/html|application\/xhtml/i.test(type) || (!type && isInternal) };
    }
    result ??= { status: null, error: "too many redirects", chain, finalUrl: current, html: false };
    statuses.set(url, result);
    return result;
  }

  // Missing images, scripts and stylesheets on the page being crawled.
  const onResponse = (res: PwResponse) => {
    const req = res.request();
    if (req.isNavigationRequest() || res.status() < 400 || !currentPage) return;
    const kind = kindForResource(req.resourceType());
    if (kind === "resource" && !["font", "media"].includes(req.resourceType())) return;
    if (judgeStatus(res.status()) !== "broken") return;
    recordResource(req.url(), kind, res.status(), problemForStatus(res.status()));
  };
  const onFailed = (req: PwRequest) => {
    const failure = req.failure()?.errorText ?? "";
    // Aborted requests are usually the page moving on; blocked ones are our own guard.
    if (req.isNavigationRequest() || !currentPage || /ERR_ABORTED|BLOCKED_BY_CLIENT/i.test(failure)) return;
    const type = req.resourceType();
    if (!["image", "script", "stylesheet", "font", "media"].includes(type)) return;
    recordResource(req.url(), kindForResource(type), null, problemForError(failure), failure);
  };
  function recordResource(url: string, kind: LinkKind, status: number | null, problem: string, detail?: string) {
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    let entry = resources.find((r) => r.url === url);
    if (!entry) {
      if (resources.length >= MAX_LIST) return;
      resources.push((entry = { url, kind, status, problem, ...(detail ? { detail } : {}), found_on: [] }));
    }
    addFoundOn(entry.found_on, { page: currentPage, text: "" });
  }
  session.page.on("response", onResponse);
  session.page.on("requestfailed", onFailed);

  let lastProgress = 0;
  async function progress(force = false) {
    if (!force && Date.now() - lastProgress < 2000) return false;
    lastProgress = Date.now();
    const broken = [...statuses.values()].filter((s) => s.status === null || judgeStatus(s.status) === "broken").length + resources.length;
    const { data } = await update({ pages_checked: pages, links_checked: statuses.size, broken_count: broken, heartbeat_at: new Date().toISOString() })
      .select("cancel_requested")
      .maybeSingle();
    return data?.cancel_requested === true;
  }
  const outOfTime = () => Date.now() - startedAt > TIME_LIMIT_MS;

  try {
    const startUrl = normalizeLink(start.url.toString(), start.url.toString())!;
    target(startUrl, "page");
    enqueue(startUrl);
    const first = await fetchStatus(startUrl, session.context.request, true);
    if (first.status === null || judgeStatus(first.status) !== "ok") {
      await fail(`The start page couldn't be opened (${first.status ?? first.error}).`);
      return;
    }

    // Pages listed in the sitemap are crawled too, so pages nothing links to are still checked.
    const sitemapUrl = new URL("/sitemap.xml", startUrl).toString();
    try {
      const res = await session.context.request.fetch(sitemapUrl, { maxRedirects: 0, timeout: REQUEST_TIMEOUT_MS, failOnStatusCode: false });
      if (res.ok() && /xml/i.test(res.headers()["content-type"] ?? "")) {
        for (const loc of parseSitemap((await res.text()).slice(0, 2_000_000))) {
          const url = normalizeLink(loc, sitemapUrl);
          if (url && internal(url) && !isUnsafeLink(url)) {
            target(url, "link", { page: sitemapUrl, text: "sitemap.xml" });
            enqueue(url);
          }
        }
      }
      await res.dispose();
    } catch {
      /* no sitemap */
    }

    while (queue.length) {
      if (pages >= row.max_pages) {
        stopReason = "page_limit";
        break;
      }
      if (outOfTime()) {
        stopReason = "time_limit";
        break;
      }
      if (await progress()) {
        stopReason = "cancelled";
        break;
      }
      const url = queue.shift()!;
      const status = await fetchStatus(url, session.context.request, true);
      if (status.status === null || judgeStatus(status.status) !== "ok" || !status.html || !internal(status.finalUrl)) continue;

      await sleep(PAGE_GAP_MS);
      currentPage = status.finalUrl;
      try {
        await session.goto(status.finalUrl);
      } catch {
        currentPage = "";
        continue;
      }
      pages++;
      const wall = await session.botWall();
      if (wall) {
        stopReason = "bot_wall";
        currentPage = "";
        break;
      }
      const here = session.page.url();
      // A page that moved the visitor off the site (client-side redirect) isn't crawled further.
      if (!internal(here)) {
        currentPage = "";
        continue;
      }
      const links = await session.page
        .evaluate((max) => {
          const out: { href: string; abs: string; text: string }[] = [];
          for (const el of Array.from(document.querySelectorAll("a[href], area[href]"))) {
            const a = el as HTMLAnchorElement;
            const text = (a.innerText || a.getAttribute("aria-label") || a.title || a.querySelector("img")?.alt || "").trim();
            out.push({ href: a.getAttribute("href") ?? "", abs: a.href, text: text.slice(0, 120) });
            if (out.length >= max) break;
          }
          return out;
        }, MAX_LINKS_PER_PAGE)
        .catch(() => []);
      currentPage = "";
      for (const link of links) {
        if (isNonHttpLink(link.href)) continue;
        const url = normalizeLink(link.abs || link.href, here);
        if (!url) continue;
        const found = { page: here, text: link.text };
        if (isUnsafeLink(url)) {
          let entry = skipped.find((s) => s.url === url);
          if (!entry && skipped.length < MAX_LIST) skipped.push((entry = { url, reason: "unsafe", found_on: [] }));
          if (entry) addFoundOn((entry.found_on ??= []), found);
          continue;
        }
        if (internal(url)) {
          target(url, "link", found);
          enqueue(url);
        } else {
          target(url, "external", found);
        }
      }
    }

    // Links found on crawled pages are still checked when the page limit stopped the crawl.
    if (stopReason === "page_limit" || stopReason === "time_limit") {
      for (const url of queue.slice(0, row.max_pages * 3)) {
        if (outOfTime() || (await progress())) break;
        await fetchStatus(url, session.context.request, true);
      }
    }

    // Links to other sites: status only, a few at a time, never crawled.
    if (stopReason !== "cancelled" && stopReason !== "bot_wall") {
      const externals = [...targets.entries()].filter(([, t]) => t.kind === "external").map(([url]) => url);
      const todo = externals.slice(0, MAX_EXTERNAL);
      for (const url of externals.slice(MAX_EXTERNAL)) {
        if (skipped.length < MAX_LIST) skipped.push({ url, reason: "limit", found_on: targets.get(url)?.found_on ?? [] });
      }
      for (let i = 0; i < todo.length && !outOfTime(); i += EXTERNAL_CONCURRENCY) {
        if (await progress()) {
          stopReason = "cancelled";
          break;
        }
        await Promise.all(todo.slice(i, i + EXTERNAL_CONCURRENCY).map((url) => fetchStatus(url, external, false)));
      }
    }

    const results = buildResults(targets, statuses, resources, skipped);
    await update({
      status: stopReason === "cancelled" ? "cancelled" : "completed",
      stop_reason: stopReason,
      pages_checked: pages,
      links_checked: statuses.size,
      broken_count: results.broken.length,
      results: results as never,
      heartbeat_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
    });
  } catch (err) {
    await fail(`The link check stopped: ${errText(err)}`);
  } finally {
    session.page.off("response", onResponse);
    session.page.off("requestfailed", onFailed);
    await session.close();
    await external.dispose().catch(() => {});
  }
}
