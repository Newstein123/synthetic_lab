"use client";

import { useState } from "react";
import { NativeSelect } from "@/components/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RunDetail } from "@/lib/repo/runs";
import { cn } from "@/lib/utils";
import { lookup, OUTCOME_STYLES } from "./run-utils";

export function ActionTable({ data }: { data: RunDetail }) {
  const l = lookup(data);
  const [sessionId, setSessionId] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const rows = data.actions.filter(
    (a) => (sessionId === "all" || a.session_id === sessionId) && (outcome === "all" || a.outcome === outcome),
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="sm:w-56">
          <NativeSelect value={sessionId} onChange={(e) => setSessionId(e.target.value)} aria-label="Filter by synthetic user">
            <option value="all">All synthetic users</option>
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {l.user(s.synthetic_user_id)?.name ?? s.id}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="sm:w-48">
          <NativeSelect value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Filter by outcome">
            <option value="all">All outcomes</option>
            {["success", "error", "rejected", "blocked", "denied"].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </NativeSelect>
        </div>
        <span className="self-center text-sm text-muted-foreground sm:ml-auto">{rows.length} actions</span>
      </div>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>User</TableHead>
              <TableHead>Task</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Target / value</TableHead>
              <TableHead>Outcome</TableHead>
              <TableHead className="text-right">ms</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((a) => {
              const task = l.task(a.task_id);
              return (
                <TableRow key={a.id}>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {new Date(a.created_at).toLocaleTimeString()}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{l.user(l.session(a.session_id)?.synthetic_user_id ?? "")?.name}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {task ? `${task.position + 1}` : "—"}.{a.step_index + 1}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{a.action_type}</TableCell>
                  <TableCell className="max-w-[340px] text-xs">
                    <div className="truncate">{a.target_description ?? "—"}</div>
                    {a.value && <div className="truncate text-muted-foreground">“{a.value}”</div>}
                    {a.error && <div className="truncate text-red-700">{a.error}</div>}
                  </TableCell>
                  <TableCell>
                    <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", OUTCOME_STYLES[a.outcome])}>{a.outcome}</span>
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">{a.duration_ms}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
