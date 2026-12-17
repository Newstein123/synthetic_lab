"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  FileText,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  PlayCircle,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/synthetic-users", label: "Synthetic Users", icon: Users },
  { href: "/experiments", label: "Research Experiments", icon: FlaskConical },
  { href: "/runs", label: "Simulation Runs", icon: PlayCircle },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/decisions", label: "Decision Center", icon: ClipboardCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar({ footer }: { footer: React.ReactNode }) {
  return <SidebarFrame pathname={usePathname()} footer={footer} />;
}

export function SidebarFrame({ pathname, footer }: { pathname: string; footer?: React.ReactNode }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex print:hidden">
      <SidebarContent pathname={pathname} footer={footer} />
    </aside>
  );
}

export function SidebarContent({
  pathname,
  footer,
  onNavigate,
}: {
  pathname: string;
  footer?: React.ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <>
      <Link href="/" onClick={onNavigate} className="flex h-16 items-center gap-2.5 px-5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold text-foreground">SyntheticLab</div>
          <div className="text-[11px] text-muted-foreground">Product research & simulation</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-0.5 px-3 py-3" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground")} />
              {label}
            </Link>
          );
        })}
      </nav>
      {footer && <div className="border-t border-sidebar-border p-4">{footer}</div>}
    </>
  );
}
