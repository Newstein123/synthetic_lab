import { Suspense } from "react";
import { AppSidebar, SidebarFrame } from "@/components/app-sidebar";
import { MobileNav } from "@/components/mobile-nav";
import { PageSkeleton } from "@/components/page-skeleton";
import { SidebarStatus } from "@/components/sidebar-status";

export default function PlatformLayout({ children }: LayoutProps<"/">) {
  const status = (
    <Suspense fallback={null}>
      <SidebarStatus />
    </Suspense>
  );
  return (
    <div className="min-h-screen bg-background">
      {/* usePathname() is request data; the static frame renders until it resolves. */}
      <Suspense fallback={<SidebarFrame pathname="" status={status} />}>
        <AppSidebar status={status} />
        <MobileNav />
      </Suspense>
      <main className="lg:pl-60 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}
