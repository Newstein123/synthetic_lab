"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/client";

export function PrintButton() {
  const t = useMessages().shell;
  return (
    <Button variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer /> {t.print}
    </Button>
  );
}
