import "server-only";
import { checkUrl } from "./url-guard";

export type PreflightResult = { ok: true; finalUrl: string } | { ok: false; reason: string };

const LOGIN_WALLS: [RegExp, string][] = [
  [/vercel\.com\/(sso-api|login)/i, "Vercel Deployment Protection (turn it off for this deployment or use the production URL)"],
  [/netlify\.(com|app)\/.*(login|auth)/i, "Netlify password protection"],
  [/accounts\.google\.com|login\.microsoftonline\.com|auth0\.com|okta\.com/i, "a single sign-on login page"],
];

/**
 * Opens the start URL the way the browser worker will, following redirects
 * manually and validating every hop against the allowed domains. Catches login
 * walls and off-domain redirects before a usability test is saved or started.
 */
export async function preflightStartUrl(url: string, allowedDomains: string[]): Promise<PreflightResult> {
  let current = url;
  for (let hop = 0; hop <= 5; hop++) {
    const verdict = await checkUrl(current, { allowedDomains });
    if (!verdict.ok) {
      const wall = LOGIN_WALLS.find(([re]) => re.test(current));
      return {
        ok: false,
        reason: wall
          ? `The site redirects to a login page (${wall[1]}), so synthetic participants could not get in.`
          : hop === 0
            ? verdict.reason
            : `The start URL redirects to ${new URL(current).hostname}, which is outside the allowed domains (${verdict.reason}).`,
      };
    }
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
        headers: { "X-SyntheticLab-Test": "1", "User-Agent": "SyntheticLab preflight" },
      });
    } catch {
      return { ok: false, reason: `The site could not be reached (${new URL(current).hostname}).` };
    }
    await res.body?.cancel().catch(() => {});
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).toString();
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: `The site answered ${res.status} (access denied), so synthetic participants could not get in.` };
    }
    if (res.status >= 400) return { ok: false, reason: `The start page returned HTTP ${res.status}.` };
    return { ok: true, finalUrl: current };
  }
  return { ok: false, reason: "The start URL redirects too many times." };
}
