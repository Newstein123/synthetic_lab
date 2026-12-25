import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { filterToDomains, type StorageState } from "@/lib/browser/storage-state";
import { decryptSession, encryptSession } from "@/lib/security/session-crypto";
import { judgeLogin, textOverlap, type PageSignals } from "@/lib/browser/login-signals";

beforeAll(() => {
  process.env.SYNTHETICLAB_SESSION_KEY = randomBytes(32).toString("base64");
});

describe("session encryption", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encryptSession('{"cookies":[]}');
    const b = encryptSession('{"cookies":[]}');
    expect(a).not.toBe(b);
    expect(decryptSession(a)).toBe('{"cookies":[]}');
  });

  it("rejects tampered ciphertext", () => {
    const parts = encryptSession("secret session").split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSession(parts.join("."))).toThrow();
  });

  it("fails without a key", () => {
    const key = process.env.SYNTHETICLAB_SESSION_KEY;
    delete process.env.SYNTHETICLAB_SESSION_KEY;
    expect(() => encryptSession("x")).toThrow(/SYNTHETICLAB_SESSION_KEY/);
    process.env.SYNTHETICLAB_SESSION_KEY = key;
  });
});

describe("filterToDomains", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  const cookie = (domain: string, expires = -1, name = "sid") => ({ name, value: "v", domain, path: "/", expires, httpOnly: true, secure: true, sameSite: "Lax" as const });
  const state: StorageState = {
    cookies: [
      cookie("app.example.com"),
      cookie(".example.com", now / 1000 + 3600, "remember"),
      cookie("accounts.google.com", -1, "SID"),
      cookie("github.com", -1, "user_session"),
      cookie("app.example.com", now / 1000 - 10, "old"),
    ],
    origins: [
      { origin: "https://app.example.com", localStorage: [{ name: "token", value: "t" }] },
      { origin: "https://accounts.google.com", localStorage: [{ name: "g", value: "x" }] },
    ],
  };

  it("keeps only the project's domains and drops identity-provider and expired cookies", () => {
    const f = filterToDomains(state, ["example.com"], now);
    expect(f.state.cookies.map((c) => c.name)).toEqual(["sid", "remember"]);
    expect(f.state.origins.map((o) => o.origin)).toEqual(["https://app.example.com"]);
    expect(f.domains).toEqual(expect.arrayContaining(["app.example.com", "example.com"]));
  });

  it("expires with the earliest cookie, and never later than 7 days", () => {
    expect(filterToDomains(state, ["example.com"], now).expiresAt?.getTime()).toBe(now + 3600_000);
    const sessionOnly = { cookies: [cookie("example.com")], origins: [] };
    expect(filterToDomains(sessionOnly, ["example.com"], now).expiresAt?.getTime()).toBe(now + 7 * 86400_000);
  });
});

describe("login check verdict", () => {
  const page = (over: Partial<PageSignals> = {}): PageSignals => ({
    url: "https://shop.example.com/",
    passwordField: false,
    signInControl: false,
    signOutControl: false,
    text: "Welcome to the shop products cart help",
    ...over,
  });

  it("says signed out when the saved login still lands on a sign-in page", () => {
    expect(judgeLogin(page({ passwordField: true }), page({ passwordField: true })).reason).toBe("sign_in_page");
    expect(judgeLogin(page({ url: "https://shop.example.com/login?next=/" }), page()).status).toBe("signed_out");
  });

  it("says signed in when a sign-out control or a different page appears only with the login", () => {
    expect(judgeLogin(page({ signOutControl: true }), page({ signInControl: true })).reason).toBe("sign_out_link");
    expect(judgeLogin(page(), page({ url: "https://shop.example.com/login" })).reason).toBe("asks_without");
    expect(judgeLogin(page(), page({ signInControl: true })).reason).toBe("sign_in_link_gone");
    expect(judgeLogin(page({ text: "Your dashboard orders invoices settings billing" }), page()).reason).toBe("different_page");
  });

  it("does not claim either way when both visits look alike", () => {
    expect(judgeLogin(page({ signInControl: true }), page({ signInControl: true })).reason).toBe("still_offers_sign_in");
    expect(judgeLogin(page(), page())).toEqual({ status: "unclear", reason: "same_page" });
  });

  it("measures text overlap by shared words", () => {
    expect(textOverlap("a b c", "a b c")).toBe(1);
    expect(textOverlap("a b", "c d")).toBe(0);
  });
});
