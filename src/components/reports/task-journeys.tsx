import { ChevronRight } from "lucide-react";
import { TaskOutcomeBadge } from "@/components/runs/task-outcome-badge";
import { fmt, plural } from "@/i18n/format";
import { getMessages } from "@/i18n/server";
import type { ExperimentConfig, ResponseRow } from "@/lib/db/types";
import type { BrowserStepView } from "@/lib/repo/runs";
import { journey } from "@/lib/research/ux-issues";

const MAX_PAGES = 7;

/** The pages each tester went through on each task, in order, ending with the outcome. */
export async function TaskJourneys({ cfg, responses, steps }: { cfg: ExperimentConfig; responses: ResponseRow[]; steps: BrowserStepView[] }) {
  const t = (await getMessages()).reports;
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{t.ux.journeys}</h3>
        <p className="text-xs text-muted-foreground">{t.ux.journeysHint}</p>
      </div>
      {cfg.questions.map((q) => (
        <div key={q.position} className="rounded-xl border p-3 print:break-inside-avoid">
          <p className="text-sm font-medium">
            {fmt(t.taskHeading, { n: q.position + 1 })} <span className="font-normal text-muted-foreground">{q.text}</span>
          </p>
          <ul className="mt-2 space-y-2">
            {cfg.participants.map((p) => {
              const r = responses.find((x) => x.question_position === q.position && x.persona_snapshot_id === p.snapshot_id);
              if (!r?.task_outcome || r.task_outcome === "cancelled") return null;
              const pages = journey(steps.filter((s) => s.response_id === r.id));
              const shown = pages.length > MAX_PAGES ? [...pages.slice(0, 2), ...pages.slice(-(MAX_PAGES - 3))] : pages;
              return (
                <li key={p.snapshot_id} className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-3">
                  <span className="w-36 shrink-0 truncate font-medium">{p.name}</span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                    {shown.map((page, i) => (
                      <span key={i} className="inline-flex items-center gap-1">
                        {i > 0 && <ChevronRight className="size-3 text-muted-foreground" aria-hidden />}
                        {pages.length > MAX_PAGES && i === 2 && (
                          <>
                            <span className="text-muted-foreground">{plural(t.ux.morePages, pages.length - shown.length)}</span>
                            <ChevronRight className="size-3 text-muted-foreground" aria-hidden />
                          </>
                        )}
                        <span className="max-w-48 truncate rounded bg-muted px-1.5 py-0.5 font-mono">{page}</span>
                      </span>
                    ))}
                    <ChevronRight className="size-3 text-muted-foreground" aria-hidden />
                    <TaskOutcomeBadge outcome={r.task_outcome} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
