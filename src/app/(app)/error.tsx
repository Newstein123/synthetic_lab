"use client";

import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="Something went wrong"
      description="The page could not be loaded. Your data is safe; try again in a moment."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
