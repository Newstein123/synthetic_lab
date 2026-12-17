import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "InvoicePro", template: "%s | InvoicePro" } };

export default function SandboxLayout({ children }: LayoutProps<"/sandbox/invoicepro">) {
  return <div className="min-h-screen bg-white font-sans text-slate-800">{children}</div>;
}
