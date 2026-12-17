import { Suspense } from "react";
import { AppShell } from "./shell";

export default function InvoiceProAppLayout({ children }: LayoutProps<"/sandbox/invoicepro/app">) {
  return (
    <Suspense fallback={<div className="p-10 text-sm text-slate-400">Loading…</div>}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
