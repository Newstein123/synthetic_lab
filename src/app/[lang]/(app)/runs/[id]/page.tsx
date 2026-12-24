import type { Metadata } from "next";
import { RunView } from "@/components/runs/run-view";
import { getMessages } from "@/i18n/server";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import type { ExperimentConfig } from "@/lib/db/types";
import { compareWithPrevious, getRunDetail } from "@/lib/repo/runs";
import { signedUrls } from "@/lib/repo/stimuli";
import { usageSummary } from "@/lib/ai/usage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).runs.runTitle };
}

export default async function RunPage({ params }: PageProps<"/[lang]/runs/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
  const detail = await orNotFound(getRunDetail(db, id));
  const comparison = detail.run.status === "completed" ? await compareWithPrevious(db, detail.run) : null;
  const frozen = (detail.run.experiment_config as unknown as ExperimentConfig).stimuli ?? [];
  const urls = await signedUrls(db, frozen.map((st) => st.storage_path));
  const stimuli = frozen.map((st) => ({ key: st.id, ref: st.ref, caption: st.caption, url: urls.get(st.storage_path) ?? null }));
  const cost = await usageSummary(db, { runId: id });
  return <RunView initial={detail} comparison={comparison} stimuli={stimuli} cost={cost} />;
}
