"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FileText,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  PlayCircle,
  Settings,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/synthetic-users", label: "Synthetic Users", icon: Users },
  { href: "/scenarios", label: "Test Scenarios", icon: ListChecks },
  { href: "/runs", label: "Test Runs", icon: PlayCircle },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar({ status }: { status: React.ReactNode }) {
  return <SidebarFrame pathname={usePathname()} status={status} />;
}

export function SidebarFrame({ pathname, status }: { pathname: string; status: React.ReactNode }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground lg:flex print:hidden">
      <SidebarContent pathname={pathname} status={status} />
    </aside>
  );
}

export function SidebarContent({
  pathname,
  status,
  onNavigate,
}: {
  pathname: string;
  status?: React.ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <>
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-white">
          <FlaskConical className="size-4.5" />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold text-white">SyntheticLab</div>
          <div className="text-[11px] text-sidebar-foreground/60">AI product research</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-4">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-white"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-white",
              )}
            >
              <Icon className={cn("size-4", active && "text-sidebar-primary")} />
              {label}
            </Link>
          );
        })}
      </nav>
      {status && <div className="border-t border-sidebar-border p-4">{status}</div>}
      <div className="flex items-center gap-2 px-5 pb-4 text-[11px] text-sidebar-foreground/50">
        <BarChart3 className="size-3" /> Prototype v0.1
      </div>
    </>
  );
}
