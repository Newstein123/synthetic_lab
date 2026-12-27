"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessages } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { api, toastError } from "@/lib/api-client";

export interface FlowTestOption {
  id: string;
  name: string;
  /** The saved login the test starts with, if it starts logged in. */
  login_label: string | null;
}

/** Creates or edits a flow: a name, its usability tests in order, and whether to stop on failure. */
export function FlowBuilder({
  projectId,
  tests,
  initial,
  firstStep,
}: {
  projectId: string;
  tests: FlowTestOption[];
  initial?: { id: string; name: string; stop_on_failure: boolean; experiment_ids: string[] };
  /** Start a new flow with this test as step 1 (from a test's "Add to a flow"). */
  firstStep?: string;
}) {
  const t = useMessages().flows.builder;
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [stop, setStop] = useState(initial?.stop_on_failure ?? true);
  const [steps, setSteps] = useState<string[]>(
    initial?.experiment_ids ??
      (firstStep && tests.some((x) => x.id === firstStep)
        ? [firstStep, ...tests.filter((x) => x.id !== firstStep).slice(0, 1).map((x) => x.id)]
        : tests.slice(0, Math.min(2, tests.length)).map((x) => x.id)),
  );
  const [busy, setBusy] = useState(false);

  const setStep = (i: number, id: string) => setSteps((s) => s.map((v, j) => (j === i ? id : v)));
  const move = (i: number, d: -1 | 1) =>
    setSteps((s) => {
      const next = [...s];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, stop_on_failure: stop, experiment_ids: steps };
      if (initial) {
        await api(`/api/flows/${initial.id}`, { method: "PATCH", body });
        toast.success(t.saved);
        router.push(`/flows/${initial.id}`);
      } else {
        const { flow } = await api<{ flow: { id: string } }>("/api/flows", { method: "POST", body: { ...body, project_id: projectId } });
        toast.success(t.created);
        router.push(`/flows/${flow.id}`);
      }
      router.refresh();
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <Label htmlFor="flow-name">{t.name}</Label>
        <Input id="flow-name" required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePlaceholder} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.stepsTitle}</CardTitle>
          <CardDescription>{t.stepsHint}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <ol className="space-y-2">
            {steps.map((id, i) => {
              const test = tests.find((x) => x.id === id);
              return (
                <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                  <div className="min-w-48 flex-1">
                    <NativeSelect aria-label={fmt(t.pickTest, { n: i + 1 })} value={id} onChange={(e) => setStep(i, e.target.value)}>
                      {tests.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <KeyRound className="size-3" /> {test?.login_label ? fmt(t.login, { label: test.login_label }) : t.loginNone}
                  </span>
                  <div className="ml-auto flex gap-1">
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={fmt(t.moveUp, { n: i + 1 })} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={fmt(t.moveDown, { n: i + 1 })}
                      disabled={i === steps.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={fmt(t.remove, { n: i + 1 })}
                      disabled={steps.length === 1}
                      onClick={() => setSteps((s) => s.filter((_, j) => j !== i))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
          {steps.length < 10 && (
            <Button type="button" size="sm" variant="outline" onClick={() => setSteps((s) => [...s, tests[0].id])}>
              <Plus /> {t.addStep}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">{t.oneTester}</p>
        </CardContent>
      </Card>

      <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={stop} onChange={(e) => setStop(e.target.checked)} />
        <span>
          <span className="block font-medium">{t.stopOnFailure}</span>
          <span className="block text-xs text-muted-foreground">{t.stopOnFailureHint}</span>
        </span>
      </label>

      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !name.trim() || !steps.length}>
          {busy && <Loader2 className="animate-spin" />} {t.save}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={busy}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
