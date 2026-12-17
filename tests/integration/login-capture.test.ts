import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, expect, it } from "vitest";

/*
 * Login capture against a real browser: a "person" signs in on the fixture
 * site (its button stands in for a social login), then only the site's
 * cookies and local storage are captured; other sites' cookies are dropped.
 */
let server: ChildProcess;
beforeAll(async () => {
  process.env.SYNTHETICLAB_ALLOW_LOCAL_TARGETS = "true";
  server = spawn("node", ["tests/fixtures/serve.mjs"], { env: { ...process.env, PORT: "4177" }, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
});
afterAll(() => {
  server.kill();
});

it("captures only the allowed domain's session after a human-style sign-in", async () => {
  const { GuardedSession, getBrowser } = await import("@/lib/browser/session");
  const { captureState } = await import("@/lib/browser/login-recorder");
  const session = await GuardedSession.create(null);
  try {
    await session.goto("http://localhost:4177/login.html");
    await session.page.getByRole("button", { name: "Continue with Acme ID" }).click();
    await session.page.waitForURL(/account\.html/);
    // A cookie another site would have set during a social login.
    await session.context.addCookies([{ name: "SID", value: "google", domain: ".google.com", path: "/", secure: true, sameSite: "None" }]);

    const captured = await captureState(session.context, ["localhost"]);
    expect(captured.state.cookies.map((c) => c.name)).toEqual(["acme_session"]);
    expect(captured.state.origins.map((o) => o.origin)).toEqual(["http://localhost:4177"]);
    expect(captured.domains).toEqual(["localhost"]);
  } finally {
    await session.close();
    await (await getBrowser()).close();
  }
});
