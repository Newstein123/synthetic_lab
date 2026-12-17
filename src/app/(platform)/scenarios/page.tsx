import Link from "next/link";
import { connection } from "next/server";
import { ListChecks, Plus } from "lucide-react";
import { DemoBadge } from "@/components/demo";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatRelative } from "@/lib/format";
import { listScenarios } from "@/lib/repo/scenarios";

export const metadata = { title: "Test Scenarios" };

export default async function ScenariosPage() {
  await connection();
  const scenarios = await listScenarios();
  return (
    <>
      <PageHeader
        title="Test Scenarios"
        description="A scenario combines an objective, ordered tasks with completion conditions, and the synthetic users who will attempt them."
        actions={
          <Link href="/scenarios/new" className={buttonVariants()}>
            <Plus /> New scenario
          </Link>
        }
      />
      {scenarios.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No scenarios yet"
          action={
            <Link href="/scenarios/new" className={buttonVariants()}>
              <Plus /> New scenario
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {scenarios.map((s) => (
            <Link key={s.id} href={`/scenarios/${s.id}`} className="group">
              <Card className="h-full gap-3 p-5 transition-shadow group-hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-primary">{s.project?.name}</p>
                    <h3 className="font-semibold group-hover:text-primary">{s.name}</h3>
                  </div>
                  {s.is_demo && <DemoBadge />}
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">{s.objective || "No objective set"}</p>
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <span>{s.task_count} tasks</span>
                  <span>{s.synthetic_user_count} synthetic users</span>
                  <span>{s.run_count} runs</span>
                  <span className="ml-auto">Updated {formatRelative(s.updated_at)}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
