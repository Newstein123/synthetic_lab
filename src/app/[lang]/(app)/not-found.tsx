import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { getMessages } from "@/i18n/server";

export default async function NotFound() {
  const t = (await getMessages()).shell.notFound;
  return (
    <EmptyState
      icon={SearchX}
      title={t.title}
      description={t.description}
      action={
        <Link href="/" className={buttonVariants()}>
          {t.back}
        </Link>
      }
    />
  );
}
