/*
 * Pure helpers for the link checker (no browser, no network), so they can be unit tested.
 */

export type LinkKind = "page" | "link" | "external" | "image" | "script" | "stylesheet" | "resource";

export interface FoundOn {
  page: string;
  text: string;
}

export interface LinkProblem {
  url: string;
  kind: LinkKind;
  /** HTTP status, or null when there was no response. */
  status: number | null;
  /** not_found | gone | server_error | client_error | dns | connection | timeout | blocked | unverified | other */
  problem: string;
  detail?: string;
  found_on: FoundOn[];
}

export interface RedirectChain {
  url: string;
  chain: string[];
  found_on: FoundOn[];
}

export interface SkippedLink {
  url: string;
  reason: "unsafe" | "not_http" | "blocked" | "limit";
  found_on?: FoundOn[];
}

export type LinkState = "ok" | "broken" | "unverified" | "skipped";

/** One row of the full link table: every link the check looked at, working or not. */
export interface LinkRow {
  url: string;
  kind: LinkKind;
  state: LinkState;
  status: number | null;
  /** Why it's broken, unverified (a problem key) or skipped (a skipped reason). */
  problem?: string;
  /** Where the link ended up after redirects, when that differs from the link itself. */
  final_url?: string;
  found_on: FoundOn[];
}

export interface LinkCheckResults {
  broken: LinkProblem[];
  unverified: LinkProblem[];
  redirects: RedirectChain[];
  skipped: SkippedLink[];
  /** Every link checked (missing on checks made before the full table existed). */
  links?: LinkRow[];
}

/** How many example pages are kept for each link, and entries per list, so results stay small. */
export const MAX_FOUND_ON = 5;
export const MAX_LIST = 500;
/** Rows kept in the full link table. */
export const MAX_ROWS = 5000;

/** Absolute http(s) URL without its #fragment, or null for anything a crawler shouldn't follow. */
export function normalizeLink(href: string, base: string): string | null {
  const raw = href.trim();
  if (!raw || raw.startsWith("#")) return null;
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  url.hash = "";
  url.username = "";
  url.password = "";
  return url.toString();
}

/** Schemes a page can link to that aren't web pages (mail, phone, scripts). */
export function isNonHttpLink(href: string) {
  return /^\s*(mailto|tel|sms|javascript|data|blob|ftp|file):/i.test(href);
}

/**
 * Links a crawler must never open: they would sign the test account out or change data
 * (GET handlers that delete, cancel or unsubscribe exist in the wild).
 */
const UNSAFE = /(^|[/_\-.?&=])(log-?out|sign-?out|logoff|sign_out|delete|destroy|remove|unsubscribe|deactivate|cancel-?(account|subscription)|reset)([/_\-.?&=]|$)/i;
export function isUnsafeLink(url: string) {
  try {
    const u = new URL(url);
    return UNSAFE.test(decodeURIComponent(u.pathname + u.search));
  } catch {
    return true;
  }
}

/** Whether a status means the link is broken, works, or couldn't be judged (the server refuses bots). */
export function judgeStatus(status: number): "ok" | "broken" | "unverified" {
  if (status >= 200 && status < 400) return "ok";
  // Unauthorized, forbidden and rate-limited usually mean "not for robots", not a dead link;
  // 999 is LinkedIn's answer to crawlers.
  if (status === 401 || status === 403 || status === 429 || status === 999) return "unverified";
  return "broken";
}

export function problemForStatus(status: number) {
  if (status === 404) return "not_found";
  if (status === 410) return "gone";
  if (status >= 500) return "server_error";
  if (judgeStatus(status) === "unverified") return "unverified";
  return "client_error";
}

/** Network errors from fetch/Playwright, in plain words. */
export function problemForError(message: string) {
  const m = message.toLowerCase();
  if (/enotfound|name_not_resolved|could not resolve|getaddrinfo/.test(m)) return "dns";
  if (/timeout|timed out|etimedout/.test(m)) return "timeout";
  if (/econnrefused|econnreset|connection_refused|connection_reset|socket hang up|ssl|cert|tls/.test(m)) return "connection";
  if (/blocked|policy|private|metadata/.test(m)) return "blocked";
  return "other";
}

export function kindForResource(type: string): LinkKind {
  if (type === "image") return "image";
  if (type === "script") return "script";
  if (type === "stylesheet") return "stylesheet";
  return "resource";
}

/** Keeps the first few pages each link was found on (one entry per page). */
export function addFoundOn(list: FoundOn[], entry: FoundOn) {
  if (list.length >= MAX_FOUND_ON || list.some((f) => f.page === entry.page)) return;
  list.push({ page: entry.page, text: entry.text.replace(/\s+/g, " ").trim().slice(0, 120) });
}

/** Pulls page URLs out of a sitemap.xml (or sitemap index); capped. */
export function parseSitemap(xml: string, limit = 500): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    out.push(m[1].replace(/&amp;/g, "&"));
    if (out.length >= limit) break;
  }
  return out;
}

/** Broken first by how many pages link to them (most visible first), then by URL. */
export function sortProblems<T extends { found_on: FoundOn[]; url: string }>(list: T[]) {
  return [...list].sort((a, b) => b.found_on.length - a.found_on.length || a.url.localeCompare(b.url));
}

function csvCell(v: string | number | null | undefined) {
  const s = v === null || v === undefined ? "" : String(v);
  // Leading =,+,-,@ would run as a formula in spreadsheet apps.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV of every link (one row per page it was found on), working ones included. */
export function linksCsv(rows: LinkRow[]) {
  const out = [["state", "status", "url", "kind", "problem", "final_url", "found_on_page", "link_text"]];
  for (const r of rows) {
    const pages = r.found_on.length ? r.found_on : [{ page: "", text: "" }];
    for (const f of pages) {
      out.push([r.state, r.status === null ? "" : String(r.status), r.url, r.kind, r.problem ?? "", r.final_url ?? "", f.page, f.text]);
    }
  }
  return out.map((r) => r.map(csvCell).join(",")).join("\n");
}

/** CSV of the broken links (one row per page a link was found on), for sharing with developers. */
export function brokenCsv(broken: LinkProblem[]) {
  const cell = csvCell;
  const rows = [["broken_url", "kind", "status", "problem", "found_on_page", "link_text"]];
  for (const b of broken) {
    const pages = b.found_on.length ? b.found_on : [{ page: "", text: "" }];
    for (const f of pages) rows.push([b.url, b.kind, b.status === null ? "" : String(b.status), b.problem, f.page, f.text]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\n");
}

/** What a URL answered: final status (null = no response), the redirect hops, whether it's a web page. */
export interface LinkStatus {
  status: number | null;
  error?: string;
  chain: string[];
  finalUrl: string;
  html: boolean;
}

export interface LinkTarget {
  kind: LinkKind;
  found_on: FoundOn[];
}

export function buildResults(
  targets: Map<string, LinkTarget>,
  statuses: Map<string, LinkStatus>,
  resources: LinkProblem[],
  skipped: SkippedLink[],
): LinkCheckResults {
  const broken: LinkProblem[] = [];
  const unverified: LinkProblem[] = [];
  const redirects: RedirectChain[] = [];
  const working: LinkRow[] = [];
  for (const [url, t] of targets) {
    const s = statuses.get(url);
    if (!s) continue;
    const final_url = s.finalUrl !== url ? s.finalUrl : undefined;
    if (s.status === null) {
      const problem = problemForError(s.error ?? "");
      // A timeout on another site is often the site refusing robots; say "couldn't verify".
      const list = problem === "timeout" && t.kind === "external" ? unverified : broken;
      list.push({ url, kind: t.kind, status: null, problem: list === unverified ? "unverified" : problem, detail: s.error, found_on: t.found_on });
      continue;
    }
    const verdict = judgeStatus(s.status);
    if (verdict === "broken") broken.push({ url, kind: t.kind, status: s.status, problem: problemForStatus(s.status), found_on: t.found_on });
    else if (verdict === "unverified") unverified.push({ url, kind: t.kind, status: s.status, problem: "unverified", found_on: t.found_on });
    else working.push({ url, kind: t.kind, state: "ok", status: s.status, ...(final_url ? { final_url } : {}), found_on: t.found_on });
    // Two or more hops slow visitors down and often hide an outdated link.
    if (s.chain.length > 2) redirects.push({ url, chain: s.chain, found_on: t.found_on });
  }
  const allBroken = sortProblems([...broken, ...resources]);
  const allUnverified = sortProblems(unverified);
  const row = (p: LinkProblem, state: LinkState): LinkRow => ({ url: p.url, kind: p.kind, state, status: p.status, problem: p.problem, found_on: p.found_on });
  // Problems first, so the cap never drops a broken link in favour of a working one.
  const links: LinkRow[] = [
    ...allBroken.map((p) => row(p, "broken")),
    ...allUnverified.map((p) => row(p, "unverified")),
    ...sortProblems(working),
    ...skipped.map((s) => ({ url: s.url, kind: (s.reason === "limit" ? "external" : "link") as LinkKind, state: "skipped" as const, status: null, problem: s.reason, found_on: s.found_on ?? [] })),
  ].slice(0, MAX_ROWS);
  return {
    broken: allBroken.slice(0, MAX_LIST),
    unverified: allUnverified.slice(0, MAX_LIST),
    redirects: sortProblems(redirects).slice(0, MAX_LIST),
    skipped: skipped.slice(0, MAX_LIST),
    links,
  };
}
