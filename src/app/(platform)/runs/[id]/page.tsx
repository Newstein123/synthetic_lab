import { notFound } from "next/navigation";
import { connection } from "next/server";
import { RunView } from "@/components/runs/run-view";
import { getRunDetail } from "@/lib/repo/runs";

export default async function RunPage(props: PageProps<"/runs/[id]">) {
  await connection();
  const { id } = await props.params;
  const detail = await getRunDetail(id);
  if (!detail) notFound();
  return <RunView key={detail.run.id} initial={detail} />;
}
