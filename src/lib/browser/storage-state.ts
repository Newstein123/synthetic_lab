import { z } from "zod";
import { hostMatchesDomains } from "@/lib/security/url-guard";

/** Playwright's storageState format (cookies + localStorage per origin). */
export const storageState = z.object({
  cookies: z
    .array(
      z.object({
        name: z.string().max(4096),
        value: z.string().max(16384),
        domain: z.string().max(253),
        path: z.string().max(2048),
        expires: z.number(),
        httpOnly: z.boolean(),
        secure: z.boolean(),
        sameSite: z.enum(["Strict", "Lax", "None"]),
      }),
    )
    .max(300),
  origins: z
    .array(
      z.object({
        origin: z.string().max(2048),
        localStorage: z.array(z.object({ name: z.string().max(4096), value: z.string().max(65536) })).max(500),
      }),
    )
    .max(50),
});
export type StorageState = z.infer<typeof storageState>;

export interface FilteredState {
  state: StorageState;
  cookieCount: number;
  domains: string[];
  /** Earliest expiry among session-relevant cookies, or null when all are session cookies. */
  expiresAt: Date | null;
}

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Keeps only cookies and local storage that belong to the project's allowed
 * domains, so identity-provider cookies (Google, GitHub, …) are never stored.
 */
export function filterToDomains(input: StorageState, allowedDomains: string[], now = Date.now()): FilteredState {
  const cookies = input.cookies.filter(
    (c) => hostMatchesDomains(c.domain.replace(/^\./, ""), allowedDomains) && (c.expires === -1 || c.expires * 1000 > now),
  );
  const origins = input.origins.filter((o) => {
    try {
      return hostMatchesDomains(new URL(o.origin).hostname, allowedDomains);
    } catch {
      return false;
    }
  });
  const expiring = cookies.filter((c) => c.expires > 0).map((c) => c.expires * 1000);
  const earliest = expiring.length ? Math.min(...expiring) : null;
  const cap = now + DEFAULT_TTL_MS;
  return {
    state: { cookies, origins },
    cookieCount: cookies.length,
    domains: [...new Set([...cookies.map((c) => c.domain.replace(/^\./, "")), ...origins.map((o) => new URL(o.origin).hostname)])],
    // Never keep a session longer than 7 days, even if its cookies last longer.
    expiresAt: new Date(earliest ? Math.min(earliest, cap) : cap),
  };
}
