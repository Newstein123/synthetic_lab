"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, CornerDownLeft, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMessages } from "@/i18n/client";
import { api, toastError } from "@/lib/api-client";

const VIEWPORT = { width: 1280, height: 800 };
const KEYS: Record<string, string> = {
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Escape: "Escape",
  Delete: "Delete",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
};

type LiveInput =
  | { kind: "click"; x: number; y: number }
  | { kind: "type"; text: string }
  | { kind: "key"; key: string }
  | { kind: "scroll"; dy: number }
  | { kind: "back" };

/**
 * The worker's hidden login browser, shown and controlled here: the latest screen is polled,
 * and clicks and keystrokes are sent back to be replayed in that browser.
 */
export function LiveLogin({
  projectId,
  open,
  onOpenChange,
  onSave,
  onCancel,
  busy,
  error,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
  error: string | null;
}) {
  const t = useMessages().projects.liveLogin;
  const [frame, setFrame] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [hidden, setHidden] = useState(true);
  const seq = useRef(-1);
  const typed = useRef("");
  const flush = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inputs are sent one after another so the browser receives them in the order they were made.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const send = useCallback(
    (input: LiveInput) => {
      queue.current = queue.current.then(() =>
        api(`/api/projects/${projectId}/test-session/input`, { method: "POST", body: input }).then(
          () => undefined,
          (err) => toastError(err),
        ),
      );
      return queue.current;
    },
    [projectId],
  );

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    const poll = async () => {
      try {
        const { live } = await api<{ live: { seq: number; frame: string | null; url: string | null } | null }>(
          `/api/projects/${projectId}/test-session/live?after=${seq.current}`,
        );
        if (!stopped && live?.frame) {
          seq.current = live.seq;
          setFrame(`data:image/jpeg;base64,${live.frame}`);
          setUrl(live.url);
        }
      } catch {
        /* the next poll retries */
      }
    };
    void poll();
    const timer = setInterval(poll, 700);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [open, projectId]);

  function click(e: React.MouseEvent<HTMLImageElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - box.left) / box.width) * VIEWPORT.width);
    const y = Math.round(((e.clientY - box.top) / box.height) * VIEWPORT.height);
    e.currentTarget.parentElement?.focus();
    void send({ kind: "click", x: Math.min(Math.max(x, 0), VIEWPORT.width), y: Math.min(Math.max(y, 0), VIEWPORT.height) });
  }

  // Typing straight onto the screen: characters are batched briefly, special keys go one by one.
  function keyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const special = KEYS[e.key];
    if (!special && e.key.length !== 1) return;
    e.preventDefault();
    if (special) {
      if (typed.current) {
        void send({ kind: "type", text: typed.current });
        typed.current = "";
      }
      void send({ kind: "key", key: special });
      return;
    }
    typed.current += e.key;
    if (flush.current) clearTimeout(flush.current);
    flush.current = setTimeout(() => {
      if (typed.current) void send({ kind: "type", text: typed.current });
      typed.current = "";
    }, 250);
  }

  function typeText(e: React.FormEvent) {
    e.preventDefault();
    if (!text) return;
    void send({ kind: "type", text });
    setText("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <p className="truncate font-mono text-xs text-muted-foreground">{url ?? t.loading}</p>
        {/* A plain block around the screen: as a direct grid item, its aspect ratio would be stretched over. */}
        <div className="min-w-0">
        <div
          tabIndex={0}
          onKeyDown={keyDown}
          aria-label={t.screenLabel}
          className="relative mx-auto w-full overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-primary"
          // Never taller than 60% of the window, so the controls below stay in view.
          style={{ aspectRatio: `${VIEWPORT.width} / ${VIEWPORT.height}`, maxWidth: `calc(60vh * ${VIEWPORT.width / VIEWPORT.height})` }}
        >
          {frame ? (
            // eslint-disable-next-line @next/next/no-img-element -- live frame from the worker
            <img src={frame} alt={t.screenAlt} className="h-full w-full cursor-pointer object-contain select-none" draggable={false} onClick={click} />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t.loading}
            </div>
          )}
        </div>
        </div>
        <p className="text-xs text-muted-foreground">{t.howTo}</p>
        <form onSubmit={typeText} className="flex flex-wrap items-center gap-2">
          <Input
            id="live-login-text"
            type={hidden ? "password" : "text"}
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.typePlaceholder}
            className="min-w-48 flex-1"
            aria-label={t.typePlaceholder}
          />
          <Button type="submit" size="sm" variant="outline" disabled={!text}>
            <Send /> {t.type}
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" className="size-3.5 accent-primary" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            {t.hide}
          </label>
        </form>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["Enter", "Tab", "Backspace"] as const).map((key) => (
            <Button key={key} type="button" size="sm" variant="outline" onClick={() => send({ kind: "key", key })}>
              {key === "Enter" && <CornerDownLeft />} {t.keys[key]}
            </Button>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => send({ kind: "scroll", dy: -500 })} aria-label={t.scrollUp}>
            <ChevronUp />
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => send({ kind: "scroll", dy: 500 })} aria-label={t.scrollDown}>
            <ChevronDown />
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => send({ kind: "back" })}>
            <ArrowLeft /> {t.back}
          </Button>
        </div>
        {error && <p className="text-sm text-amber-800">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            {t.cancel}
          </Button>
          <Button type="button" onClick={onSave} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} {t.save}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
