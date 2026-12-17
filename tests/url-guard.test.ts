import { afterEach, describe, expect, it } from "vitest";
import { checkUrl, classifyIp, hostMatchesDomains } from "@/lib/security/url-guard";

describe("classifyIp", () => {
  it.each([
    ["10.1.2.3", "blocked"],
    ["172.20.0.1", "blocked"],
    ["192.168.1.1", "blocked"],
    ["169.254.169.254", "blocked"],
    ["100.64.0.1", "blocked"],
    ["0.0.0.0", "blocked"],
    ["127.0.0.1", "loopback"],
    ["::1", "loopback"],
    ["fe80::1", "blocked"],
    ["fd00:ec2::254", "blocked"],
    ["::ffff:10.0.0.1", "blocked"],
    ["::ffff:127.0.0.1", "loopback"],
    ["8.8.8.8", "public"],
    ["2606:4700:4700::1111", "public"],
  ])("%s → %s", (ip, expected) => {
    expect(classifyIp(ip)).toBe(expected);
  });
});

describe("hostMatchesDomains", () => {
  it("matches exact host and subdomains only", () => {
    expect(hostMatchesDomains("example.com", ["example.com"])).toBe(true);
    expect(hostMatchesDomains("app.example.com", ["example.com"])).toBe(true);
    expect(hostMatchesDomains("evilexample.com", ["example.com"])).toBe(false);
    expect(hostMatchesDomains("example.com.evil.io", ["example.com"])).toBe(false);
  });
});

describe("checkUrl", () => {
  const original = process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS;
  afterEach(() => {
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = original;
  });

  it("rejects non-http schemes and embedded credentials", async () => {
    expect((await checkUrl("file:///etc/passwd")).ok).toBe(false);
    expect((await checkUrl("javascript:alert(1)")).ok).toBe(false);
    expect((await checkUrl("https://user:pw@example.com")).ok).toBe(false);
  });

  it("always blocks metadata endpoints, even with local targets allowed", async () => {
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
    expect((await checkUrl("http://169.254.169.254/latest/meta-data")).ok).toBe(false);
    expect((await checkUrl("http://metadata.google.internal/")).ok).toBe(false);
    expect((await checkUrl("http://[fd00:ec2::254]/")).ok).toBe(false);
  });

  it("blocks private ranges by IP literal", async () => {
    expect((await checkUrl("http://10.0.0.5/admin")).ok).toBe(false);
    expect((await checkUrl("http://192.168.0.1/")).ok).toBe(false);
  });

  it("gates loopback on the env flag", async () => {
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "false";
    expect((await checkUrl("http://127.0.0.1:3000/")).ok).toBe(false);
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
    expect((await checkUrl("http://127.0.0.1:3000/")).ok).toBe(true);
  });

  it("enforces the authorized domain list", async () => {
    process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
    const r = await checkUrl("http://127.0.0.1:3000/", { allowedDomains: ["example.com"] });
    expect(r.ok).toBe(false);
  });
});
