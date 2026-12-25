/*
 * Judging whether a saved test login carries over. The worker opens the test website twice,
 * with the saved login and without it, and reads a few signals from each page. The verdict is
 * a hint for the user, shown next to a screenshot of the page with the login: never proof.
 */

export interface PageSignals {
  url: string;
  /** A visible password field. */
  passwordField: boolean;
  /** A visible "Log in" / "Sign in" link or button. */
  signInControl: boolean;
  /** A "Log out" / "Sign out" link or button anywhere in the page (often inside a closed menu). */
  signOutControl: boolean;
  /** The page's visible text, normalised and cut short. */
  text: string;
}

/** Why the check decided what it did; the app shows each reason in the user's language. */
export const LOGIN_REASONS = [
  "sign_in_page",
  "sign_out_link",
  "asks_without",
  "sign_in_link_gone",
  "different_page",
  "still_offers_sign_in",
  "same_page",
  "bot_wall",
  "no_site",
  "error",
  // Set by the app, not the worker: the check was never picked up.
  "no_worker",
] as const;
export type LoginReason = (typeof LOGIN_REASONS)[number];
export type LoginVerdict = { status: "signed_in" | "signed_out" | "unclear"; reason: LoginReason };

const LOGIN_PATH = /\/(log-?in|sign-?in|auth|session|account\/login)(\/|$|\?)/i;

/** Word-set overlap of two texts, 0–1. */
export function textOverlap(a: string, b: string) {
  const wa = new Set(a.toLowerCase().split(/\s+/).filter(Boolean));
  const wb = new Set(b.toLowerCase().split(/\s+/).filter(Boolean));
  if (!wa.size && !wb.size) return 1;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / (wa.size + wb.size - shared);
}

export function judgeLogin(withLogin: PageSignals, without: PageSignals): LoginVerdict {
  const path = (url: string) => {
    try {
      return new URL(url).pathname;
    } catch {
      return url;
    }
  };
  if (withLogin.passwordField || LOGIN_PATH.test(path(withLogin.url))) {
    return { status: "signed_out", reason: "sign_in_page" };
  }
  if (withLogin.signOutControl && !without.signOutControl) {
    return { status: "signed_in", reason: "sign_out_link" };
  }
  if (without.passwordField || LOGIN_PATH.test(path(without.url))) {
    return { status: "signed_in", reason: "asks_without" };
  }
  if (without.signInControl && !withLogin.signInControl) {
    return { status: "signed_in", reason: "sign_in_link_gone" };
  }
  if (textOverlap(withLogin.text, without.text) < 0.5) {
    return { status: "signed_in", reason: "different_page" };
  }
  if (withLogin.signInControl) {
    return { status: "signed_out", reason: "still_offers_sign_in" };
  }
  return { status: "unclear", reason: "same_page" };
}

/** Runs in the page: the signals above. Kept free of outside references for page.evaluate. */
export function readSignals(): Omit<PageSignals, "url"> {
  const visible = (el: Element) => {
    const r = (el as HTMLElement).getBoundingClientRect();
    const style = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };
  const label = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute("aria-label") || el.getAttribute("value") || "").trim().toLowerCase();
  const controls = Array.from(document.querySelectorAll("a, button, [role=button], [role=menuitem], input[type=submit]"));
  const signIn = /^(log ?in|sign ?in|login|signin|ログイン|サインイン)$/;
  const signOut = /^(log ?out|sign ?out|logout|signout|ログアウト|サインアウト)$/;
  return {
    passwordField: Array.from(document.querySelectorAll("input[type=password]")).some(visible),
    signInControl: controls.some((el) => signIn.test(label(el)) && visible(el)),
    signOutControl: controls.some((el) => signOut.test(label(el)) || /log-?out|sign-?out/i.test(el.getAttribute("href") ?? "")),
    text: (document.body?.innerText ?? "").replace(/\s+/g, " ").slice(0, 4000),
  };
}
