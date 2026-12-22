"use client";

import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useMessages();
  return (
    <EmptyState
      icon={AlertTriangle}
      title={t.common.somethingWentWrong}
      description={t.shell.error.description}
      action={<Button onClick={reset}>{t.common.tryAgain}</Button>}
    />
  );
}
