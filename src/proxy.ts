import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, pickLocale } from "@/i18n/config";

const PUBLIC_PATHS = ["/welcome", "/login", "/signup", "/forgot-password", "/auth", "/terms", "/privacy"];
const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Refreshes the Supabase session cookie. Signed-out visitors see the landing
 * page at / and are sent to /login from everywhere else. Pages are served from
 * app/[lang]: the language comes from the `lang` cookie or the browser, and
 * URLs stay unprefixed. /ja/... and /en/... links set the language and redirect.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const prefix = pathname.split("/")[1];
  if (isLocale(prefix)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(prefix.length + 1) || "/";
    const redirect = NextResponse.redirect(url);
    redirect.cookies.set(LOCALE_COOKIE, prefix, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
    return redirect;
  }

  // Session cookies and cache headers from the refresh, applied to whatever response goes out.
  const setCookies: { name: string; value: string; options: object }[] = [];
  const setHeaders: Record<string, string> = {};
  const finish = (response: NextResponse) => {
    setCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    Object.entries(setHeaders).forEach(([key, value]) => response.headers.set(key, value));
    return response;
  };

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          setCookies.push(...cookiesToSet);
          Object.assign(setHeaders, headers);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  let page = pathname;
  if (!signedIn && pathname === "/") {
    page = "/welcome";
  } else if (!signedIn && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return finish(NextResponse.json({ error: "Sign in required" }, { status: 401 }));
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return finish(NextResponse.redirect(url));
  }
  if (signedIn && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return finish(NextResponse.redirect(url));
  }

  // API routes and the auth callback live outside app/[lang].
  if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) return finish(NextResponse.next({ request }));

  const locale = pickLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${page === "/" ? "" : page}`;
  return finish(NextResponse.rewrite(url, { request }));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
