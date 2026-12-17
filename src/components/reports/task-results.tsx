import { TaskOutcomeBadge } from "@/components/runs/task-outcome-badge";
import type { ExperimentConfig, ResponseRow } from "@/lib/db/types";
import type { BrowserStepView } from "@/lib/repo/runs";
import { AttemptScreens } from "./attempt-screens";
import { SingleBarChart } from "./report-charts";

/** Usability-test results: outcomes per task and participant, and screenshots of where attempts failed. */
export function TaskResults({
  cfg,
  responses,
  steps,
}: {
  cfg: ExperimentConfig;
  responses: ResponseRow[];
  steps: BrowserStepView[];
}) {
  const names = new Map(cfg.participants.map((p) => [p.snapshot_id, p.name]));
  const attempts = responses.filter((r) => r.task_outcome && r.task_outcome !== "cancelled");
  const completed = attempts.filter((r) => r.task_outcome === "completed");
  const completedSteps = completed.map((r) => r.steps_taken).sort((a, b) => a - b);
  const medianSteps = completedSteps.length ? completedSteps[Math.floor(completedSteps.length / 2)] : null;
  const interventions = steps.filter((s) => s.outcome === "denied" || s.outcome === "blocked").length;
  const stepsOf = (id: string) => steps.filter((s) => s.response_id === id).sort((a, b) => a.step_index - b.step_index);
  const struggles = attempts.filter((r) => r.task_outcome !== "completed");

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Task attempts", attempts.length],
          ["Completed", `${completed.length} (${attempts.length ? Math.round((completed.length / attempts.length) * 100) : 0}%)`],
          ["Median steps when completed", medianSteps ?? "–"],
          ["Blocked or denied actions", interventions],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border p-3">
            <div className="text-xs text-muted-foreground">{k}</div>
            <div className="text-xl font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2.5 font-medium">Task</th>
              {cfg.participants.map((p) => (
                <th key={p.snapshot_id} className="p-2.5 font-medium">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cfg.questions.map((q) => (
              <tr key={q.position} className="border-t align-top">
                <td className="p-2.5">
                  <div className="font-medium">
                    {q.position + 1}. {q.text}
                  </div>
                  {q.success_criteria && <div className="text-xs text-muted-foreground">Completed when: {q.success_criteria}</div>}
                </td>
                {cfg.participants.map((p) => {
                  const r = responses.find((x) => x.question_position === q.position && x.persona_snapshot_id === p.snapshot_id);
                  return (
                    <td key={p.snapshot_id} className="p-2.5 whitespace-nowrap">
                      {r?.task_outcome ? (
                        <span className="flex items-center gap-1.5">
                          <TaskOutcomeBadge outcome={r.task_outcome} />
                          <span className="text-xs text-muted-foreground">{r.steps_taken} steps</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{r?.status === "failed" ? "Not attempted" : "–"}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border p-4">
        <h3 className="text-sm font-semibold">Completed attempts per task</h3>
        <p className="mb-2 text-xs text-muted-foreground">Out of {cfg.participants.length} synthetic participants each</p>
        <SingleBarChart
          valueLabel="Completed"
          max={cfg.participants.length}
          data={cfg.questions.map((q) => ({
            label: `Task ${q.position + 1}`,
            value: completed.filter((r) => r.question_position === q.position).length,
          }))}
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Where participants struggled</h3>
        {struggles.length === 0 ? (
          <p className="text-sm text-muted-foreground">Every participant completed every task.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {struggles.map((r) => {
              const list = stepsOf(r.id);
              const last = [...list].reverse().find((s) => s.screenshot_url);
              const note = [...list].reverse().find((s) => s.ai_thought)?.ai_thought;
              return (
                <figure key={r.id} className="overflow-hidden rounded-xl border print:break-inside-avoid">
                  {last?.screenshot_url ? (
                    <a href={last.screenshot_url} target="_blank" rel="noreferrer" className="block bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
                      <img
                        src={last.screenshot_url}
                        alt={`Last screen seen by ${names.get(r.persona_snapshot_id)} on task ${r.question_position + 1}`}
                        className="aspect-[16/10] w-full object-cover object-top"
                      />
                    </a>
                  ) : (
                    <div className="flex aspect-[16/10] items-center justify-center bg-muted text-xs text-muted-foreground">No screenshot</div>
                  )}
                  <figcaption className="space-y-1.5 p-3 text-xs">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {names.get(r.persona_snapshot_id)} · Task {r.question_position + 1} <TaskOutcomeBadge outcome={r.task_outcome} />
                    </p>
                    <p className="text-muted-foreground">{cfg.questions.find((q) => q.position === r.question_position)?.text}</p>
                    {note && <p>&ldquo;{note}&rdquo;</p>}
                    {r.concerns.length > 0 && <p className="text-amber-800">Confusion: {r.concerns.join(" · ")}</p>}
                    {last?.url_after && <p className="truncate text-muted-foreground">Last page: {last.url_after}</p>}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Screens from every attempt</h3>
          <p className="text-xs text-muted-foreground">The last screen each participant saw. Click one to step through every recorded screen.</p>
        </div>
        <AttemptScreens
          tasks={cfg.questions.map((q) => ({ position: q.position, text: q.text }))}
          participants={cfg.participants.map((p) => ({ snapshot_id: p.snapshot_id, name: p.name }))}
          responses={attempts}
          steps={steps}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Attempts were made by AI agents role-playing the personas in a real browser. Use failures to find unclear parts of
        the interface; completion rates do not predict real users&apos; success.
      </p>
    </div>
  );
}
