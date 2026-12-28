"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2Off, Loader2, ShieldCheck } from "lucide-react";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";

export interface LinkCheckLoginOption {
  id: string;
  label: string;
}

const PAGE_LIMITS = [50, 200, 500];

/** Starts a link check of the project's website, optionally as one of its saved logins. */
export function LinkCheckForm({ projectId, startUrl, logins }: { projectId: string; startUrl: string; logins: LinkCheckLoginOption[] }) {
  const t = useMessages().linkChecks.form;
  const router = useRouter();
  const [url, setUrl] = useState(startUrl);
  const [login, setLogin] = useState("");
  const [maxPages, setMaxPages] = useState(200);
  const [busy, setBusy] = useState(false);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { check } = await api<{ check: { id: string } }>(`/api/projects/${projectId}/link-checks`, {
        method: "POST",
        body: { start_url: url.trim(), login_id: login || null, max_pages: maxPages },
      });
      router.push(`/link-checks/${check.id}`);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={start} className="space-y-4 rounded-xl border bg-card p-4">
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="lc-start">{t.startUrl}</Label>
          <Input id="lc-start" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <p className="text-xs text-muted-foreground">{t.startUrlHint}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lc-login">{t.login}</Label>
          <NativeSelect id="lc-login" value={login} onChange={(e) => setLogin(e.target.value)}>
            <option value="">{t.loginNone}</option>
            {logins.map((l) => (
              <option key={l.id} value={l.id}>
                {fmt(t.loginOption, { label: l.label })}
              </option>
            ))}
          </NativeSelect>
          <p className="text-xs text-muted-foreground">{t.loginHint}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lc-pages">{t.maxPages}</Label>
          <NativeSelect id="lc-pages" value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))}>
            {PAGE_LIMITS.map((n) => (
              <option key={n} value={n}>
                {fmt(t.maxPagesOption, { n })}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> {t.safety}
      </p>
      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Link2Off />} {busy ? t.starting : t.submit}
      </Button>
    </form>
  );
}
