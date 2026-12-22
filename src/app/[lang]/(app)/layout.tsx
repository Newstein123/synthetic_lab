import { Suspense } from "react";
import { AppSidebar, SidebarFrame } from "@/components/app-sidebar";
import { MobileNav } from "@/components/mobile-nav";
import { PageSkeleton } from "@/components/page-skeleton";
import { SidebarFooter, SidebarFooterFallback } from "@/components/sidebar-footer";

export default function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const footer = (
    <Suspense fallback={<SidebarFooterFallback />}>
      <SidebarFooter />
    </Suspense>
  );
  return (
    <div className="min-h-screen bg-background">
      {/* usePathname() is request data; the static frame renders until it resolves. */}
      <Suspense fallback={<SidebarFrame pathname="" footer={footer} />}>
        <AppSidebar footer={footer} />
        <MobileNav footer={footer} />
      </Suspense>
      <main className="lg:pl-64 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:max-w-none print:p-0">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}
