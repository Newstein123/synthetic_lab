import type { Metadata } from "next";
import { LinkCheckView } from "@/components/link-checks/link-check-view";
import { requireSession } from "@/lib/auth";
import { orNotFound } from "@/lib/db/util";
import { getLinkCheck } from "@/lib/repo/link-checks";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).linkChecks.title };
}

export default async function LinkCheckPage({ params }: PageProps<"/[lang]/link-checks/[id]">) {
  const { id } = await params;
  const { db } = await requireSession();
  const check = await orNotFound(getLinkCheck(db, id));
  return <LinkCheckView key={check.id} initial={check} />;
}
