"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { FlaskConical, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarContent } from "@/components/app-sidebar";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 print:hidden items-center justify-between border-b bg-sidebar px-4 text-white lg:hidden">
        <div className="flex items-center gap-2 font-semibold">
          <FlaskConical className="size-4 text-sidebar-primary" /> SyntheticLab
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-white hover:bg-sidebar-accent hover:text-white"
          aria-label="Open navigation"
          onClick={() => setOpen(true)}
        >
          <Menu />
        </Button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-sidebar text-sidebar-foreground">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-4 right-3 text-white hover:bg-sidebar-accent hover:text-white"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
            <SidebarContent pathname={pathname} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
