"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarContent } from "@/components/app-sidebar";
import { useMessages } from "@/i18n/client";

export function MobileNav({ footer }: { footer?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const t = useMessages().shell;
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card px-4 lg:hidden print:hidden">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-4 text-primary" /> SyntheticLab
        </div>
        <Button variant="ghost" size="icon" aria-label={t.openNavigation} onClick={() => setOpen(true)}>
          <Menu />
        </Button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar text-sidebar-foreground">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-4 right-3"
              aria-label={t.closeNavigation}
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
            <SidebarContent pathname={pathname} footer={footer} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
