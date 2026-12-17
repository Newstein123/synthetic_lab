import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="Not found"
      description="This item does not exist, was deleted, or belongs to another account."
      action={
        <Link href="/" className={buttonVariants()}>
          Back to overview
        </Link>
      }
    />
  );
}
