"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PlayCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, toastError } from "@/lib/api-client";
import type { IntegrationStatus } from "@/lib/status";

export function StartRunCard({
  scenarioId,
  taskCount,
  userCount,
  targetUrl,
  status,
}: {
  scenarioId: string;
  taskCount: number;
  userCount: number;
  targetUrl: string | null;
  status: IntegrationStatus;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const blockers = [
    !status.gemini.configured && "Gemini API key is not configured",
    !status.playwright.available && status.playwright.detail,
    !targetUrl && "Project has no website",
    taskCount === 0 && "Add at least one task",
    userCount === 0 && "Assign at least one synthetic user",
  ].filter(Boolean) as string[];

  async function start() {
    setStarting(true);
    try {
      const run = await api<{ id: string }>("/api/runs", { method: "POST", body: { scenario_id: scenarioId } });
      router.push(`/runs/${run.id}`);
    } catch (err) {
      toastError(err);
      setStarting(false);
    }
  }

  return (
    <Card className="border-primary/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PlayCircle className="size-4 text-primary" /> Run simulation
        </CardTitle>
        <CardDescription>
          {userCount} synthetic user{userCount === 1 ? "" : "s"} × {taskCount} task{taskCount === 1 ? "" : "s"} in
          isolated Chromium sessions, planned step-by-step by Gemini.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {blockers.length > 0 ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="mb-1 font-semibold">Live run unavailable (demo mode)</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
            Browsing is restricted to the project&apos;s authorized domains; destructive actions pause for your approval.
          </p>
        )}
        <Button className="w-full" onClick={start} disabled={blockers.length > 0 || starting}>
          {starting ? <Loader2 className="animate-spin" /> : <PlayCircle />} Start test run
        </Button>
      </CardContent>
    </Card>
  );
}
