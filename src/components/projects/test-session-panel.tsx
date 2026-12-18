"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, api, toastError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";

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
}

const TRANSIENT = new Set(["recording_requested", "recording", "save_requested"]);

/** Saved test login for usability tests behind a login (any method, including social login). */
export function TestSessionPanel({ projectId, initial }: { projectId: string; initial?: TestSessionInfo | null }) {
  const router = useRouter();
  const [session, setSession] = useState(initial ?? null);
  const [busy, setBusy] = useState(false);
  // Whether this server can open a login window (off in production); null until known.
  const [canRecord, setCanRecord] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const status = session?.status ?? "none";
  const expired = Boolean(session?.expired);

  const refresh = useCallback(async () => {
    try {
      const { session: next } = await api<{ session: TestSessionInfo | null }>(`/api/projects/${projectId}/test-session`);
      setSession(next);
      if (next?.status === "active") router.refresh();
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
    if (!TRANSIENT.has(status)) return;
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [status, refresh]);

  async function record(action: "start" | "save" | "cancel") {
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/test-session/record`, { method: "POST", body: { action } });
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
      if (!res.ok) throw new ApiError(data.error ?? `Upload failed (${res.status})`, res.status);
      setSession(data.session);
      toast.success("Test login saved");
      router.refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function revoke() {
    if (!window.confirm("Delete the saved test login? Logged-in tests can't run until a new one is saved.")) return;
    setBusy(true);
    try {
      await api(`/api/projects/${projectId}/test-session`, { method: "DELETE" });
      setSession(null);
      toast.success("Saved test login deleted");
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
        <KeyRound className="size-3.5 text-muted-foreground" /> Saved test login
      </p>

      {status === "active" && !expired ? (
        <>
          <p className="text-xs text-emerald-700">
            Active · {session!.cookie_count} cookie{session!.cookie_count === 1 ? "" : "s"} for {session!.domains.join(", ") || "local storage only"} ·
            expires {formatDate(session!.expires_at)}
          </p>
          {shortLived(session!) && (
            <p className="text-xs text-amber-800">
              This website ends its logins within the hour. Record it again right before you start a run.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canRecord && (
              <Button type="button" size="sm" variant="outline" onClick={() => record("start")} disabled={busy}>
                Record again
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={revoke} disabled={busy}>
              Delete
            </Button>
          </div>
        </>
      ) : status === "recording_requested" ? (
        <Waiting text="Waiting for the browser worker to open a login window… (it must run on a computer with a screen: npm run worker)" onCancel={() => record("cancel")} busy={busy} />
      ) : status === "recording" ? (
        <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950">
          <p>
            A browser window is open on the computer running the worker. <strong>Sign in there with your test account</strong>{" "}
            (any method, including Google or GitHub), then click Save session.
          </p>
          {session?.error && <p className="text-amber-800">{session.error}</p>}
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => record("save")} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Save session
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => record("cancel")} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      ) : status === "save_requested" ? (
        <Waiting text="Saving the session…" busy={busy} />
      ) : (
        <>
          {expired && <p className="text-xs text-amber-800">The saved test login has expired. Record it again.</p>}
          {(status === "failed" || status === "cancelled") && session?.error && <p className="text-xs text-amber-800">{session.error}</p>}
          <p className="text-xs text-muted-foreground">
            For pages behind a login. You sign in once by hand with a <strong>dedicated test account</strong>, never a real
            customer&apos;s. Only the session cookies for this website are kept, encrypted. Passwords are never seen.
          </p>
          <div className="flex flex-wrap gap-2">
            {canRecord && (
              <Button type="button" size="sm" variant="outline" onClick={() => record("start")} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Record test login
              </Button>
            )}
            <Button type="button" size="sm" variant={canRecord === false ? "outline" : "ghost"} onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy && canRecord === false ? <Loader2 className="animate-spin" /> : <Upload />} Upload session file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="Session file"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Session file: run <code className="font-mono">npx playwright codegen --save-storage=auth.json &lt;your site&gt;</code>, sign in, close
            the window, then upload <code className="font-mono">auth.json</code>.
          </p>
        </>
      )}
    </div>
  );
}

/** The website issued a login that lasts under an hour (e.g. a 10-minute session cookie). */
function shortLived(s: TestSessionInfo) {
  return Boolean(s.expires_at && s.recorded_at && new Date(s.expires_at).getTime() - new Date(s.recorded_at).getTime() < 60 * 60 * 1000);
}

function Waiting({ text, onCancel, busy }: { text: string; onCancel?: () => void; busy: boolean }) {
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
      <p className="flex items-start gap-1.5">
        <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" /> {text}
      </p>
      {onCancel && (
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      )}
    </div>
  );
}
