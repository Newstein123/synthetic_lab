"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, CircleHelp, KeyRound, Loader2, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { ApiError, api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { LiveLogin } from "./live-login";

export interface TestSessionInfo {
  status: string;
  source: string;
  cookie_count: number;
  domains: string[];
  expires_at: string | null;
  recorded_at: string | null;
  error: string | null;
  /** Computed on the server. */
  expired: boolean;
  /** "Check login" result (see login-check). */
  check_status: string | null;
  checked_at: string | null;
  check_url: string | null;
  check_note: string | null;
  check_frame: string | null;
}

const TRANSIENT = new Set(["recording_requested", "recording", "save_requested"]);
const CHECKING = new Set(["requested", "running"]);

/** Saved test login for usability tests behind a login (any method, including social login). */
export function TestSessionPanel({ projectId, initial }: { projectId: string; initial?: TestSessionInfo | null }) {
  const t = useMessages().projects.testSession;
  const locale = useLocale();
  const router = useRouter();
  const [session, setSession] = useState(initial ?? null);
  const [busy, setBusy] = useState(false);
  const [liveOpen, setLiveOpen] = useState(true);
  // Whether this server can open a login browser; null until known.
  const [canRecord, setCanRecord] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const status = session?.status ?? "none";
  const expired = Boolean(session?.expired);
  const checking = CHECKING.has(session?.check_status ?? "");
  const lastStatus = useRef(status);

  const refresh = useCallback(async () => {
    try {
      const { session: next } = await api<{ session: TestSessionInfo | null }>(`/api/projects/${projectId}/test-session`);
      setSession(next);
      // A login was just saved: refresh the page so forms see it (not on every check poll).
      if (next?.status === "active" && lastStatus.current !== "active") router.refresh();
      lastStatus.current = next?.status ?? "none";
    } catch {
      /* transient polling errors are ignored */
    }
  }, [projectId, router]);

  // Loads whether recording is available and, when embedded without server-provided state
  // (experiment builder), the current login.
  useEffect(() => {
    api<{ session: TestSessionInfo | null; recording: boolean }>(`/api/projects/${projectId}/test-session`)
      .then(({ session: next, recording }) => {
        setCanRecord(recording);
        if (initial !== undefined) return;
        setSession(next);
        // The page was rendered before this login was saved: refresh so the form sees it.
        if (next?.status === "active" && !next.expired) router.refresh();
      })
      .catch(() => {});
  }, [initial, projectId, router]);

  useEffect(() => {
    if (!TRANSIENT.has(status) && !checking) return;
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [status, checking, refresh]);

  async function check() {
    setBusy(true);
    try {
      const { session: next } = await api<{ session: TestSessionInfo }>(`/api/projects/${projectId}/test-session/check`, { method: "POST" });
      setSession(next);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function record(action: "start" | "save" | "cancel") {
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/test-session/record`, { method: "POST", body: { action } });
      if (action === "start") setLiveOpen(true);
      await refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch(`/api/projects/${projectId}/test-session`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? fmt(t.uploadFailed, { status: res.status }), res.status);
      setSession(data.session);
      toast.success(t.saved);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function revoke() {
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/test-session`, { method: "DELETE" });
      setSession(null);
      toast.success(t.deleted);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border-t pt-3">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <KeyRound className="size-3.5 text-muted-foreground" /> {t.title}
      </p>

      {status === "active" && !expired ? (
        <>
          <p className="text-xs text-emerald-700">
            {plural(t.active, session!.cookie_count, {
              domains: session!.domains.join(", ") || t.localStorageOnly,
              date: formatDate(session!.expires_at, locale),
            })}
          </p>
          {shortLived(session!) && (
            <p className="text-xs text-amber-800">
              {t.shortLived}
            </p>
          )}
          <LoginCheck session={session!} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={check} disabled={busy || checking}>
              {checking ? <Loader2 className="animate-spin" /> : <ShieldCheck />} {session!.check_status ? t.check.again : t.check.run}
            </Button>
            {canRecord && (
              <Button type="button" size="sm" variant="outline" onClick={() => record("start")} disabled={busy}>
                {t.recordAgain}
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={revoke} disabled={busy}>
              {t.delete}
            </Button>
          </div>
        </>
      ) : status === "recording_requested" ? (
        <Waiting text={t.waitingWorker} onCancel={() => record("cancel")} busy={busy} />
      ) : status === "recording" ? (
        <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950">
          <p>
            {t.recording.before}
            <strong>{t.recording.strong}</strong>
            {t.recording.after}
          </p>
          {session?.error && <p className="text-amber-800">{session.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => setLiveOpen(true)}>
              {t.openBrowser}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => record("save")} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} {t.saveSession}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => record("cancel")} disabled={busy}>
              {t.cancel}
            </Button>
          </div>
          <LiveLogin
            projectId={projectId}
            open={liveOpen}
            onOpenChange={setLiveOpen}
            onSave={() => record("save")}
            onCancel={() => record("cancel")}
            busy={busy}
            error={session?.error ?? null}
          />
        </div>
      ) : status === "save_requested" ? (
        <Waiting text={t.saving} busy={busy} />
      ) : (
        <>
          {expired && <p className="text-xs text-amber-800">{t.expired}</p>}
          {(status === "failed" || status === "cancelled") && session?.error && <p className="text-xs text-amber-800">{session.error}</p>}
          <p className="text-xs text-muted-foreground">
            {t.intro.before}
            <strong>{t.intro.strong}</strong>
            {t.intro.after}
          </p>
          <p className="text-xs text-muted-foreground">{t.loginAdvice}</p>
          <div className="flex flex-wrap gap-2">
            {canRecord && (
              <Button type="button" size="sm" variant="outline" onClick={() => record("start")} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} {t.record}
              </Button>
            )}
            <Button type="button" size="sm" variant={canRecord === false ? "outline" : "ghost"} onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy && canRecord === false ? <Loader2 className="animate-spin" /> : <Upload />} {t.upload}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label={t.fileLabel}
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t.fileHint.before}
            <code className="font-mono">npx playwright codegen --save-storage=auth.json &lt;your site&gt;</code>
            {t.fileHint.middle}
            <code className="font-mono">auth.json</code>
            {t.fileHint.after}
          </p>
        </>
      )}
    </div>
  );
}

const CHECK_LOOK = {
  signed_in: { icon: CircleCheck, className: "text-emerald-700" },
  signed_out: { icon: CircleAlert, className: "text-amber-800" },
  unclear: { icon: CircleHelp, className: "text-muted-foreground" },
  failed: { icon: CircleAlert, className: "text-amber-800" },
} as const;

/** The latest "Check login" result: a verdict, why, and the page a tester would see. */
function LoginCheck({ session }: { session: TestSessionInfo }) {
  const t = useMessages().projects.testSession.check;
  const locale = useLocale();
  const status = session.check_status;
  if (!status) return null;
  if (CHECKING.has(status)) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> {t.checking}
      </p>
    );
  }
  const look = CHECK_LOOK[status as keyof typeof CHECK_LOOK] ?? CHECK_LOOK.unclear;
  // "error: <message>" carries the error text after the reason.
  const note = session.check_note ?? "";
  const cut = note.indexOf(": ");
  const reason = cut < 0 ? note : note.slice(0, cut);
  const detail = cut < 0 ? "" : note.slice(cut + 2);
  const why = t.reasons[reason as keyof typeof t.reasons];
  return (
    <div className="space-y-1.5 rounded-lg border p-2.5 text-xs">
      <p className={`flex items-center gap-1.5 font-medium ${look.className}`}>
        <look.icon className="size-3.5 shrink-0" /> {t.status[status as keyof typeof t.status] ?? status}
      </p>
      {session.checked_at && <p className="text-[11px] text-muted-foreground">{fmt(t.checkedAt, { date: formatDate(session.checked_at, locale) })}</p>}
      {why && (
        <p className="text-muted-foreground">
          {why}
          {detail && <span className="block font-mono text-[11px] break-all">{detail}</span>}
        </p>
      )}
      {session.check_frame && (
        <details>
          <summary className="cursor-pointer text-primary">{t.screenshot}</summary>
          {session.check_url && <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{session.check_url}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element -- screenshot from the worker */}
          <img src={`data:image/jpeg;base64,${session.check_frame}`} alt={t.screenshotAlt} className="mt-1 w-full rounded border" />
        </details>
      )}
      <p className="text-[11px] text-muted-foreground">{t.hint}</p>
    </div>
  );
}

/** The website issued a login that lasts under an hour (e.g. a 10-minute session cookie). */
function shortLived(s: TestSessionInfo) {
  return Boolean(s.expires_at && s.recorded_at && new Date(s.expires_at).getTime() - new Date(s.recorded_at).getTime() < 60 * 60 * 1000);
}

function Waiting({ text, onCancel, busy }: { text: string; onCancel?: () => void; busy: boolean }) {
  const t = useMessages().projects.testSession;
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
      <p className="flex items-start gap-1.5">
        <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" /> {text}
      </p>
      {onCancel && (
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={busy}>
          {t.cancel}
        </Button>
      )}
    </div>
  );
}
