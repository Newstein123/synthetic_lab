"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/i18n/auth-errors";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { createClient } from "@/lib/supabase/browser";

/** Step 1: emails a reset link. The link signs the user in and opens /reset-password. */
export function ForgotPasswordForm() {
  const t = useMessages().auth;
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => params.get("error"));
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    });
    setBusy(false);
    if (error) {
      setError(authErrorMessage(t, error.message, error.status));
      return;
    }
    // Same message whether or not the account exists, so the form can't be used to look up emails.
    setSent(true);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t.resetHeading}</h1>
        <p className="text-sm text-muted-foreground">{t.resetSubtitle}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {sent && (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {fmt(t.resetSent, { email })}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}
        {t.sendResetLink}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t.remembered}{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          {t.signIn}
        </Link>
      </p>
    </form>
  );
}

/** Step 2: sets a new password for the signed-in user (signed in by the reset link). */
export function NewPasswordForm() {
  const t = useMessages().auth;
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError(t.passwordsDontMatch);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(authErrorMessage(t, error.message, error.status));
      return;
    }
    toast.success(t.passwordUpdated);
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t.newPasswordTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.newPasswordSubtitle}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">{t.newPassword}</Label>
        <Input
          id="password"
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        <p className="text-xs text-muted-foreground">{t.passwordHint}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">{t.confirmPassword}</Label>
        <Input
          id="confirm"
          type="password"
          required
          minLength={8}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}
        {t.saveNewPassword}
      </Button>
    </form>
  );
}
