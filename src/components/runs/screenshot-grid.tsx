"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PersonaAvatar } from "@/components/persona-avatar";
import type { ScreenshotRow } from "@/lib/db/types";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { lookup, screenshotUrl } from "./run-utils";
import { ScreenshotDialog } from "./screenshot-dialog";

export function ScreenshotGrid({ data }: { data: RunDetail }) {
  const [sessionId, setSessionId] = useState("all");
  const [open, setOpen] = useState<ScreenshotRow | null>(null);
  const l = lookup(data);

  if (data.screenshots.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title="No screenshots"
        description={
          data.run.mode === "demo"
            ? "Demo data has no screenshots because no browser executed it."
            : "Screenshots are captured before every action during a live run."
        }
      />
    );
  }
  const shots = sessionId === "all" ? data.screenshots : data.screenshots.filter((s) => s.session_id === sessionId);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSessionId("all")}
          className={cn("rounded-full border px-3 py-1 text-sm", sessionId === "all" ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
        >
          All ({data.screenshots.length})
        </button>
        {data.sessions.map((s) => {
          const u = l.user(s.synthetic_user_id);
          return (
            <button
              key={s.id}
              onClick={() => setSessionId(s.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border py-0.5 pr-3 pl-0.5 text-sm",
                sessionId === s.id ? "border-primary bg-accent" : "hover:bg-muted",
              )}
            >
              {u && <PersonaAvatar name={u.name} color={u.avatar_color} size="sm" />}
              {u?.name}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {shots.map((s) => {
          const u = l.user(l.session(s.session_id)?.synthetic_user_id ?? "");
          const task = s.task_id ? l.task(s.task_id) : null;
          return (
            <button key={s.id} onClick={() => setOpen(s)} className="group overflow-hidden rounded-lg border bg-card text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={screenshotUrl(s.id)} alt={s.page_title} loading="lazy" className="aspect-[16/10] w-full object-cover object-top transition-transform group-hover:scale-[1.03]" />
              <div className="space-y-0.5 border-t p-2 text-xs">
                <div className="truncate font-medium">{s.page_title || s.page_url}</div>
                <div className="truncate text-muted-foreground">
                  {u?.name.split(" ")[0]} · {task ? `Task ${task.position + 1}` : "—"} · step {s.step_index + 1}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <ScreenshotDialog shot={open} onClose={() => setOpen(null)} />
    </div>
  );
}
