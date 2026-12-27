"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, CircleHelp, KeyRound, Loader2, Plus, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale, useMessages } from "@/i18n/client";
import { fmt, plural } from "@/i18n/format";
import { ApiError, api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { LiveLogin } from "./live-login";

export interface TestSessionInfo {
  id: string;
  label: string;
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

async function uploadFile(url: string, file: File, fields: Record<string, string>, failed: string) {
  const form = new FormData();
  form.set("file", file);
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const res = await fetch(url, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? fmt(failed, { status: res.status }), res.status);
  return data.login as TestSessionInfo;
}

/**
 * Saved test logins for usability tests behind a login, one per role (e.g. Recruiter, Candidate).
 * Each usability test picks the login its testers start with.
 */
export function TestLoginsPanel({ projectId, initial }: { projectId: string; initial?: TestSessionInfo[] }) {
  const t = useMessages().projects.testSession;
  const router = useRouter();
  const [logins, setLogins] = useState<TestSessionInfo[]>(initial ?? []);
  // Whether this server can open a login browser; null until known.
  const [canRecord, setCanRecord] = useState<boolean | null>(null);
  const [max, setMax] = useState(5);
  const [adding, setAdding] = useState(false);
  const base = `/api/projects/${projectId}/test-logins`;
  const active = useRef(new Set((initial ?? []).filter((l) => l.status === "active").map((l) => l.id)));
  const pending = logins.some((l) => TRANSIENT.has(l.status) || CHECKING.has(l.check_status ?? ""));

  const refresh = useCallback(async () => {
    try {
      const { logins: next } = await api<{ logins: TestSessionInfo[] }>(base);
      setLogins(next);
      // A login was just saved: refresh the page so forms see it (not on every check poll).
      const nowActive = new Set(next.filter((l) => l.status === "active").map((l) => l.id));
      if ([...nowActive].some((id) => !active.current.has(id))) router.refresh();
      active.current = nowActive;
    } catch {
      /* transient polling errors are ignored */
    }
  }, [base, router]);

  // Loads whether recording is available and, when embedded without server-provided state
  // (experiment builder), the current logins.
  useEffect(() => {
    api<{ logins: TestSessionInfo[]; recording: boolean; max: number }>(base)
      .then(({ logins: next, recording, max: limit }) => {
        setCanRecord(recording);
        setMax(limit);
        if (initial !== undefined) return;
        setLogins(next);
        active.current = new Set(next.filter((l) => l.status === "active").map((l) => l.id));
      })
      .catch(() => {});
  }, [initial, base]);

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [pending, refresh]);

  const replace = (login: TestSessionInfo | null, id: string) =>
    setLogins((current) => (login ? current.map((l) => (l.id === id ? login : l)) : current.filter((l) => l.id !== id)));

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <KeyRound className="size-3.5 text-muted-foreground" /> {t.title}
      </p>
      {!logins.length && (
        <>
          <p className="text-xs text-muted-foreground">
            {t.intro.before}
            <strong>{t.intro.strong}</strong>
            {t.intro.after}
          </p>
          <p className="text-xs text-muted-foreground">{t.loginAdvice}</p>
        </>
      )}
      {logins.length > 0 && (
        // Sized by the panel's own width: one column in the test builder, up to three on the project page.
        <div className="@container">
          <div className="grid items-start gap-2 @2xl:grid-cols-2 @5xl:grid-cols-3">
            {logins.map((login) => (
              <LoginItem
                key={login.id}
                base={`${base}/${login.id}`}
                login={login}
                canRecord={canRecord}
                onChange={(next) => replace(next, login.id)}
                onRefresh={refresh}
              />
            ))}
          </div>
        </div>
      )}
      {logins.length < max &&
        (!logins.length || adding ? (
          <AddLogin
            base={base}
            first={!logins.length}
            canRecord={canRecord}
            onAdded={(login) => {
              setLogins((current) => [...current, login]);
              setAdding(false);
              if (login.status === "active") router.refresh();
            }}
            onCancel={logins.length ? () => setAdding(false) : undefined}
          />
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> {t.add.another}
          </Button>
        ))}
      {logins.length >= max && <p className="text-[11px] text-muted-foreground">{fmt(t.add.max, { max })}</p>}
    </div>
  );
}

/** Names a new login, then records it in the worker's browser or uploads a session file. */
function AddLogin({
  base,
  first,
  canRecord,
  onAdded,
  onCancel,
}: {
  base: string;
  first: boolean;
  canRecord: boolean | null;
  onAdded: (login: TestSessionInfo) => void;
  onCancel?: () => void;
}) {
  const t = useMessages().projects.testSession;
  const [label, setLabel] = useState(first ? t.add.firstLabel : "");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const named = label.trim().length > 0;

  async function record() {
    setBusy(true);
    try {
      const { login } = await api<{ login: TestSessionInfo }>(base, { method: "POST", body: { label } });
      onAdded(login);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      onAdded(await uploadFile(base, file, { label }, t.uploadFailed));
      toast.success(t.saved);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-dashed p-2.5">
      <div className="space-y-1">
        <Label htmlFor={`${base}-label`} className="text-xs">
          {t.add.label}
        </Label>
        <Input
          id={`${base}-label`}
          value={label}
          maxLength={40}
          placeholder={t.add.placeholder}
          onChange={(e) => setLabel(e.target.value)}
          className="h-8 max-w-64 text-sm"
        />
        <p className="text-[11px] text-muted-foreground">{t.add.hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canRecord && (
          <Button type="button" size="sm" variant="outline" onClick={record} disabled={busy || !named}>
            {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} {t.record}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant={canRecord === false ? "outline" : "ghost"}
          onClick={() => fileRef.current?.click()}
          disabled={busy || !named}
        >
          {busy && canRecord === false ? <Loader2 className="animate-spin" /> : <Upload />} {t.upload}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
            {t.cancel}
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label={t.fileLabel}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
      </div>
      <FileHint />
    </div>
  );
}

function FileHint() {
  const t = useMessages().projects.testSession;
  return (
    <p className="text-[11px] text-muted-foreground">
      {t.fileHint.before}
      <code className="font-mono">npx playwright codegen --save-storage=auth.json &lt;your site&gt;</code>
      {t.fileHint.middle}
      <code className="font-mono">auth.json</code>
      {t.fileHint.after}
    </p>
  );
}

/** One named login: its state, its latest check, and record / check / delete actions. */
function LoginItem({
  base,
  login,
  canRecord,
  onChange,
  onRefresh,
}: {
  base: string;
  login: TestSessionInfo;
  canRecord: boolean | null;
  onChange: (login: TestSessionInfo | null) => void;
  onRefresh: () => Promise<void>;
}) {
  const t = useMessages().projects.testSession;
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [liveOpen, setLiveOpen] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const { status, expired } = login;
  const checking = CHECKING.has(login.check_status ?? "");

  async function check() {
    setBusy(true);
    try {
      const { login: next } = await api<{ login: TestSessionInfo }>(`${base}/check`, { method: "POST" });
      onChange(next);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function record(action: "start" | "save" | "cancel") {
    setBusy(true);
    try {
      await api(`${base}/record`, { method: "POST", body: { action } });
      if (action === "start") setLiveOpen(true);
      await onRefresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      onChange(await uploadFile(base, file, {}, t.uploadFailed));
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
    if (!window.confirm(fmt(t.deleteConfirm, { label: login.label }))) return;
    setBusy(true);
    try {
      await api(base, { method: "DELETE" });
      onChange(null);
      toast.success(t.deleted);
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border p-2.5" data-testid="test-login">
      <p className="text-sm font-medium">{login.label}</p>
      {status === "active" && !expired ? (
        <>
          <p className="text-xs text-emerald-700">
            {plural(t.active, login.cookie_count, {
              domains: login.domains.join(", ") || t.localStorageOnly,
              date: formatDate(login.expires_at, locale),
            })}
          </p>
          {shortLived(login) && <p className="text-xs text-amber-800">{t.shortLived}</p>}
          <LoginCheck session={login} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={check} disabled={busy || checking}>
              {checking ? <Loader2 className="animate-spin" /> : <ShieldCheck />} {login.check_status ? t.check.again : t.check.run}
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
            <strong>{fmt(t.recording.strong, { label: login.label })}</strong>
            {t.recording.after}
          </p>
          {login.error && <p className="text-amber-800">{login.error}</p>}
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
            base={base}
            open={liveOpen}
            onOpenChange={setLiveOpen}
            onSave={() => record("save")}
            onCancel={() => record("cancel")}
            busy={busy}
            error={login.error ?? null}
          />
        </div>
      ) : status === "save_requested" ? (
        <Waiting text={t.saving} busy={busy} />
      ) : (
        <>
          {expired && <p className="text-xs text-amber-800">{t.expired}</p>}
          {(status === "failed" || status === "cancelled") && login.error && <p className="text-xs text-amber-800">{login.error}</p>}
          <div className="flex flex-wrap gap-2">
            {canRecord && (
              <Button type="button" size="sm" variant="outline" onClick={() => record("start")} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} {t.recordAgain}
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload /> {t.upload}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={revoke} disabled={busy}>
              {t.delete}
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
      <p className={`flex flex-wrap items-center gap-x-1.5 font-medium ${look.className}`}>
        <look.icon className="size-3.5 shrink-0" /> {t.status[status as keyof typeof t.status] ?? status}
        {session.checked_at && (
          <span className="text-[11px] font-normal text-muted-foreground">· {fmt(t.checkedAt, { date: formatDate(session.checked_at, locale) })}</span>
        )}
      </p>
      {why && (
        <p className="text-muted-foreground">
          {why}
          {detail && <span className="block font-mono text-[11px] break-all">{detail}</span>}
        </p>
      )}
      {session.check_frame ? (
        <details>
          <summary className="cursor-pointer text-primary">{t.screenshot}</summary>
          <p className="mt-1 text-[11px] text-muted-foreground">{t.hint}</p>
          {session.check_url && <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{session.check_url}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element -- screenshot from the worker */}
          <img src={`data:image/jpeg;base64,${session.check_frame}`} alt={t.screenshotAlt} className="mt-1 w-full rounded border" />
        </details>
      ) : (
        <p className="text-[11px] text-muted-foreground">{t.hint}</p>
      )}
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
