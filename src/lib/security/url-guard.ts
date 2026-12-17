import "server-only";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { config } from "@/lib/config";

/**
 * Network egress policy for simulated browsing.
 *
 * - Only http(s) URLs.
 * - Cloud metadata hostnames/IPs are always blocked.
 * - Private, link-local, CGNAT, multicast and reserved ranges are blocked.
 * - Loopback is allowed only when SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true (for the bundled sandbox).
 * - Top-level navigations must stay within the application's allowed domains.
 */

const METADATA_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "instance-data",
  "instance-data.ec2.internal",
  "169.254.169.254",
  "169.254.170.2",
  "fd00:ec2::254",
  "100.100.100.200",
]);

export type GuardResult = { ok: true; url: URL } | { ok: false; reason: string };

function ipv4ToInt(ip: string) {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

function inCidr4(ip: string, cidr: string) {
  const [base, bits] = cidr.split("/");
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
];

export type IpClass = "public" | "loopback" | "blocked";

export function classifyIp(rawIp: string): IpClass {
  let ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) ip = mapped[1];

  if (net.isIPv4(ip)) {
    if (inCidr4(ip, "127.0.0.0/8")) return "loopback";
    return BLOCKED_V4.some((c) => inCidr4(ip, c)) ? "blocked" : "public";
  }
  if (net.isIPv6(ip)) {
    if (ip === "::1") return "loopback";
    if (ip === "::") return "blocked";
    if (/^f[cd]/.test(ip)) return "blocked"; // unique local fc00::/7
    if (/^fe[89ab]/.test(ip)) return "blocked"; // link-local fe80::/10
    if (/^ff/.test(ip)) return "blocked"; // multicast
    if (/^::ffff:/.test(ip) || /^64:ff9b:/.test(ip) || /^2001:db8:/.test(ip)) return "blocked";
    return "public";
  }
  return "blocked";
}

export function hostMatchesDomains(hostname: string, allowedDomains: string[]) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return allowedDomains.some((d) => {
    const domain = d.toLowerCase().trim().replace(/^\*\./, "").replace(/\.$/, "");
    return domain.length > 0 && (host === domain || host.endsWith(`.${domain}`));
  });
}

const dnsCache = new Map<string, { at: number; addresses: string[] }>();

async function resolveHost(hostname: string): Promise<string[]> {
  if (net.isIP(hostname.replace(/^\[|\]$/g, ""))) return [hostname.replace(/^\[|\]$/g, "")];
  const cached = dnsCache.get(hostname);
  if (cached && Date.now() - cached.at < 60_000) return cached.addresses;
  const results = await lookup(hostname, { all: true, verbatim: true });
  const addresses = results.map((r) => r.address);
  dnsCache.set(hostname, { at: Date.now(), addresses });
  return addresses;
}

export interface GuardOptions {
  /** When set, the hostname must match one of these domains. */
  allowedDomains?: string[];
  /** Resolve DNS and check every address (default true). */
  resolveDns?: boolean;
}

export async function checkUrl(raw: string, opts: GuardOptions = {}): Promise<GuardResult> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "Invalid URL" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: `Scheme ${url.protocol} is not allowed` };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed" };
  }
  const hostname = url.hostname.toLowerCase();
  if (METADATA_HOSTS.has(hostname) || METADATA_HOSTS.has(hostname.replace(/^\[|\]$/g, ""))) {
    return { ok: false, reason: "Cloud metadata endpoints are blocked" };
  }
  if (opts.allowedDomains && !hostMatchesDomains(hostname, opts.allowedDomains)) {
    return { ok: false, reason: `${hostname} is not in the authorized domain list` };
  }
  if (opts.resolveDns === false) return { ok: true, url };

  let addresses: string[];
  try {
    addresses = await resolveHost(hostname);
  } catch {
    return { ok: false, reason: `Could not resolve ${hostname}` };
  }
  if (!addresses.length) return { ok: false, reason: `Could not resolve ${hostname}` };
  for (const address of addresses) {
    if (METADATA_HOSTS.has(address)) return { ok: false, reason: "Cloud metadata endpoints are blocked" };
    const cls = classifyIp(address);
    if (cls === "blocked") {
      return { ok: false, reason: `${hostname} resolves to a private or reserved address (${address})` };
    }
    if (cls === "loopback" && !config.allowLocalTargets) {
      return {
        ok: false,
        reason: `${hostname} resolves to loopback (${address}); set SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true for local sandboxes`,
      };
    }
  }
  return { ok: true, url };
}

export function defaultAllowedDomains(baseUrl: string): string[] {
  try {
    return [new URL(baseUrl).hostname.toLowerCase()];
  } catch {
    return [];
  }
}
