import "server-only";
import { checkUrl } from "./url-guard";

/** "bot_protection": the site is reachable but its bot protection turns automated browsers away. */
export type PreflightResult = { ok: true; finalUrl: string } | { ok: false; reason: string; kind?: "bot_protection" };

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
export async function preflightStartUrl(url: string, allowedDomains: string[], opts: { accessToken?: string | null } = {}): Promise<PreflightResult> {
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
    let res: Response | null = null;
    // Slow sites sometimes miss the first attempt; try twice before calling the site unreachable.
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(attempt === 0 ? 10_000 : 20_000),
        headers: {
          "X-SyntheticLab-Test": "1",
          "User-Agent": "SyntheticLab preflight",
          ...(opts.accessToken ? { "X-SyntheticLab-Access": opts.accessToken } : {}),
        },
      }).catch(() => null);
    }
    if (!res) return { ok: false, reason: `The site could not be reached (${new URL(current).hostname}).` };
    await res.body?.cancel().catch(() => {});
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).toString();
      continue;
    }
    if (res.headers.get("cf-mitigated") === "challenge" || ((res.status === 403 || res.status === 503) && /cloudflare/i.test(res.headers.get("server") ?? ""))) {
      return {
        ok: false,
        kind: "bot_protection",
        reason:
          "The site's Cloudflare bot protection blocks automated browsers. Let SyntheticLab through with the access header or IP address shown in the website settings, or test a staging site.",
      };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: `The site answered ${res.status} (access denied), so synthetic participants could not get in.` };
    }
    if (res.status >= 400) return { ok: false, reason: `The start page returned HTTP ${res.status}.` };
    return { ok: true, finalUrl: current };
  }
  return { ok: false, reason: "The start URL redirects too many times." };
}
