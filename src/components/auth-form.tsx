"use client";

import { useState } from "react";
import Link from "next/link";
import { LEGAL_VERSION } from "@/components/legal/version";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/i18n/auth-errors";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { createClient } from "@/lib/supabase/browser";

/** Only allow same-site relative redirects after sign-in. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const t = useMessages().auth;
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => params.get("error"));
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const result =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: {
              // When the account accepted which version of the terms and privacy policy.
              data: { display_name: name, terms_accepted_at: new Date().toISOString(), terms_version: LEGAL_VERSION },
              emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext(params.get("next")))}`,
            },
          });
    setBusy(false);
    if (result.error) {
      setError(authErrorMessage(t, result.error.message, result.error.status));
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setNotice(fmt(t.confirmationSent, { email }));
      return;
    }
    router.replace(safeNext(params.get("next")));
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{mode === "login" ? t.signInTitle : t.signUpTitle}</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "login" ? t.signInSubtitle : t.signUpSubtitle}
        </p>
      </div>
      {mode === "signup" && (
        <div className="space-y-2">
          <Label htmlFor="name">{t.name}</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t.password}</Label>
          {mode === "login" && (
            <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
              {t.forgotPassword}
            </Link>
          )}
        </div>
        <Input
          id="password"
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
        {mode === "signup" && <p className="text-xs text-muted-foreground">{t.passwordHint}</p>}
      </div>
      {mode === "signup" && (
        <label className="flex items-start gap-2 text-sm">
          <input
            id="terms"
            type="checkbox"
            required
            className="mt-0.5 size-4 accent-primary"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>
            {t.agree.before}
            <Link href="/terms" target="_blank" className="font-medium text-primary hover:underline">
              {t.agree.terms}
            </Link>
            {t.agree.middle}
            <Link href="/privacy" target="_blank" className="font-medium text-primary hover:underline">
              {t.agree.privacy}
            </Link>
            {t.agree.after}
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}
        {mode === "login" ? t.signIn : t.createAccount}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            {t.noAccount}{" "}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              {t.createOne}
            </Link>
          </>
        ) : (
          <>
            {t.haveAccount}{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              {t.signIn}
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
