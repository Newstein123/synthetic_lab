import type { Metadata } from "next";
import { FlowRunView } from "@/components/flows/flow-run-view";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { getFlowRunDetail } from "@/lib/repo/flows";
import { advanceFlowRun } from "@/lib/research/flow-runner";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).flows.run.summaryTitle };
}

export default async function FlowRunPage({ params }: PageProps<"/[lang]/flow-runs/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
  const detail = await orNotFound(getFlowRunDetail(db, id));
  // The owner's flow run (read above through RLS): move it on if a step finished meanwhile.
  if (detail.flowRun.status === "running" && (await advanceFlowRun(id)) !== "running") {
    return <FlowRunView initial={await getFlowRunDetail(db, id)} />;
  }
  return <FlowRunView initial={detail} />;
}
