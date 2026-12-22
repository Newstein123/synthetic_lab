import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, pickLocale } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";
import { createClient } from "@/lib/supabase/server";

/** Only allow same-site relative redirects. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/**
 * Target of the links in auth emails (sign-up confirmation, password reset). Exchanges the
 * PKCE code, or verifies a token hash, for a session cookie.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("Missing confirmation code") };

  if (error) {
    const t = messagesFor(pickLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"))).auth;
    const login = new URL("/login", url.origin);
    if (next === "/reset-password") {
      // PKCE links only work in the browser that asked for them.
      const retry = new URL("/forgot-password", url.origin);
      retry.searchParams.set("error", t.resetLinkInvalid);
      return NextResponse.redirect(retry);
    }
    login.searchParams.set("error", t.confirmLinkInvalid);
    return NextResponse.redirect(login);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
