import { describe, expect, it } from "vitest";
import {
  addFoundOn,
  brokenCsv,
  buildResults,
  isNonHttpLink,
  linksCsv,
  isUnsafeLink,
  judgeStatus,
  normalizeLink,
  parseSitemap,
  problemForError,
  type LinkStatus,
  type LinkTarget,
} from "@/lib/browser/link-utils";

describe("normalizeLink", () => {
  it("resolves relative links and drops fragments and credentials", () => {
    expect(normalizeLink("docs.html#intro", "https://a.test/learn/")).toBe("https://a.test/learn/docs.html");
    expect(normalizeLink("https://u:p@a.test/x", "https://a.test/")).toBe("https://a.test/x");
  });
  it("ignores in-page anchors and non-web schemes", () => {
    expect(normalizeLink("#top", "https://a.test/")).toBeNull();
    expect(normalizeLink("mailto:x@a.test", "https://a.test/")).toBeNull();
    expect(normalizeLink("javascript:void(0)", "https://a.test/")).toBeNull();
    expect(isNonHttpLink("tel:+81")).toBe(true);
  });
});

describe("isUnsafeLink", () => {
  it("skips links that sign out or change data", () => {
    for (const u of ["https://a.test/logout", "https://a.test/users/sign_out", "https://a.test/account/delete?id=1", "https://a.test/progress/reset"]) {
      expect(isUnsafeLink(u), u).toBe(true);
    }
  });
  it("keeps ordinary pages, even with similar words inside other words", () => {
    for (const u of ["https://a.test/lessons/python", "https://a.test/blog/removable-media", "https://a.test/catalog?page=2"]) {
      expect(isUnsafeLink(u), u).toBe(false);
    }
  });
});

describe("status judgement", () => {
  it("treats robot refusals as unverified, not broken", () => {
    expect(judgeStatus(200)).toBe("ok");
    expect(judgeStatus(404)).toBe("broken");
    expect(judgeStatus(500)).toBe("broken");
    expect(judgeStatus(403)).toBe("unverified");
    expect(judgeStatus(429)).toBe("unverified");
  });
  it("names network errors", () => {
    expect(problemForError("getaddrinfo ENOTFOUND nope.test")).toBe("dns");
    expect(problemForError("connect ECONNREFUSED 127.0.0.1:9")).toBe("connection");
    expect(problemForError("Timeout 15000ms exceeded")).toBe("timeout");
  });
});

it("parses sitemaps", () => {
  expect(parseSitemap("<urlset><url><loc> https://a.test/a?x=1&amp;y=2 </loc></url><url><loc>https://a.test/b</loc></url></urlset>")).toEqual([
    "https://a.test/a?x=1&y=2",
    "https://a.test/b",
  ]);
});

it("keeps a few distinct pages per link", () => {
  const list: { page: string; text: string }[] = [];
  for (let i = 0; i < 8; i++) addFoundOn(list, { page: `https://a.test/${i % 6}`, text: "  Lesson\n 2 " });
  expect(list).toHaveLength(5);
  expect(list[0].text).toBe("Lesson 2");
});

describe("buildResults", () => {
  const targets = new Map<string, LinkTarget>([
    ["https://a.test/", { kind: "page", found_on: [] }],
    ["https://a.test/old", { kind: "link", found_on: [{ page: "https://a.test/", text: "Old" }, { page: "https://a.test/b", text: "Old" }] }],
    ["https://a.test/gone", { kind: "link", found_on: [{ page: "https://a.test/", text: "Gone" }] }],
    ["https://a.test/moved", { kind: "link", found_on: [{ page: "https://a.test/", text: "Moved" }] }],
    ["https://x.test/", { kind: "external", found_on: [{ page: "https://a.test/", text: "Partner" }] }],
    ["https://slow.test/", { kind: "external", found_on: [{ page: "https://a.test/", text: "Slow" }] }],
    ["https://in.test/", { kind: "external", found_on: [{ page: "https://a.test/", text: "LinkedIn" }] }],
    ["https://a.test/never-checked", { kind: "link", found_on: [] }],
  ]);
  const ok = (url: string, chain = [url]): LinkStatus => ({ status: 200, chain, finalUrl: chain[chain.length - 1], html: true });
  const statuses = new Map<string, LinkStatus>([
    ["https://a.test/", ok("https://a.test/")],
    ["https://a.test/old", { status: 404, chain: ["https://a.test/old"], finalUrl: "https://a.test/old", html: true }],
    ["https://a.test/gone", { status: 410, chain: ["https://a.test/gone"], finalUrl: "https://a.test/gone", html: true }],
    ["https://a.test/moved", ok("https://a.test/moved", ["https://a.test/moved", "https://a.test/m2", "https://a.test/final"])],
    ["https://x.test/", { status: null, error: "connect ECONNREFUSED", chain: ["https://x.test/"], finalUrl: "https://x.test/", html: false }],
    ["https://slow.test/", { status: null, error: "Timeout 15000ms exceeded", chain: ["https://slow.test/"], finalUrl: "https://slow.test/", html: false }],
    ["https://in.test/", { status: 999, chain: ["https://in.test/"], finalUrl: "https://in.test/", html: true }],
  ]);
  const image = { url: "https://a.test/pic.png", kind: "image" as const, status: 404, problem: "not_found", found_on: [{ page: "https://a.test/", text: "" }] };
  const r = buildResults(targets, statuses, [image], [{ url: "https://a.test/logout", reason: "unsafe" }]);

  it("lists broken links, most-linked first, with missing resources", () => {
    expect(r.broken.map((b) => [b.url, b.problem])).toEqual([
      ["https://a.test/old", "not_found"],
      ["https://a.test/gone", "gone"],
      ["https://a.test/pic.png", "not_found"],
      ["https://x.test/", "connection"],
    ]);
  });
  it("separates links it couldn't verify, redirect chains and skipped links", () => {
    expect(r.unverified.map((u) => u.url).sort()).toEqual(["https://in.test/", "https://slow.test/"]);
    expect(r.redirects).toEqual([{ url: "https://a.test/moved", chain: ["https://a.test/moved", "https://a.test/m2", "https://a.test/final"], found_on: expect.any(Array) }]);
    expect(r.skipped).toEqual([{ url: "https://a.test/logout", reason: "unsafe" }]);
  });
  it("keeps every checked link for the full table: problems first, then working, then skipped", () => {
    const rows = r.links ?? [];
    expect(rows.map((l) => [l.url, l.state])).toEqual([
      ["https://a.test/old", "broken"],
      ["https://a.test/gone", "broken"],
      ["https://a.test/pic.png", "broken"],
      ["https://x.test/", "broken"],
      ["https://in.test/", "unverified"],
      ["https://slow.test/", "unverified"],
      ["https://a.test/moved", "ok"],
      ["https://a.test/", "ok"],
      ["https://a.test/logout", "skipped"],
    ]);
    // Links never checked (e.g. past the page limit) aren't listed as working.
    expect(rows.some((l) => l.url.endsWith("never-checked"))).toBe(false);
    expect(rows.find((l) => l.url === "https://a.test/moved")?.final_url).toBe("https://a.test/final");
    expect(rows.find((l) => l.url === "https://a.test/logout")?.problem).toBe("unsafe");
  });
});

it("writes a CSV of every link with its state", () => {
  const csv = linksCsv([
    { url: "https://a.test/ok", kind: "link", state: "ok", status: 200, found_on: [{ page: "https://a.test/", text: "Home" }, { page: "https://a.test/b", text: "-1 day" }] },
    { url: "https://a.test/x", kind: "link", state: "broken", status: 404, problem: "not_found", found_on: [] },
  ]).split("\n");
  expect(csv[0]).toBe("state,status,url,kind,problem,final_url,found_on_page,link_text");
  expect(csv[1]).toBe("ok,200,https://a.test/ok,link,,,https://a.test/,Home");
  expect(csv[2]).toBe("ok,200,https://a.test/ok,link,,,https://a.test/b,'-1 day");
  expect(csv[3]).toBe("broken,404,https://a.test/x,link,not_found,,,");
});

it("writes a CSV that spreadsheets won't execute", () => {
  const csv = brokenCsv([
    { url: "https://a.test/x", kind: "link", status: 404, problem: "not_found", found_on: [{ page: "https://a.test/", text: '=HYPERLINK("evil")' }] },
  ]);
  expect(csv.split("\n")[1]).toBe(`https://a.test/x,link,404,not_found,https://a.test/,"'=HYPERLINK(""evil"")"`);
});
