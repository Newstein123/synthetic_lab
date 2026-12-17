import Link from "next/link";
import { BASE } from "@/app/sandbox/invoicepro/paths";

export function MarketingHeader() {
  return (
    <header className="border-b border-slate-100">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href={BASE} className="text-lg font-bold text-teal-700">
          InvoicePro
        </Link>
        <nav className="flex items-center gap-6 text-sm text-slate-600">
          <a href={`${BASE}#features`} className="hover:text-slate-900">
            Features
          </a>
          <a href={`${BASE}#customers`} className="hover:text-slate-900">
            Customers
          </a>
          <Link href={`${BASE}/login`} className="hover:text-slate-900">
            Sign in
          </Link>
          <Link href={`${BASE}/signup`} className="rounded-md bg-teal-600 px-4 py-2 font-medium text-white hover:bg-teal-700">
            Start free trial
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mt-24 border-t border-slate-100 bg-slate-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-slate-400">
        <span>© 2026 InvoicePro Inc. · SyntheticLab sandbox app</span>
        <nav className="flex gap-5">
          <Link href={`${BASE}/plans`} className="hover:text-slate-600">
            Plans
          </Link>
          <a href="#" className="hover:text-slate-600">
            Help
          </a>
          <a href="#" className="hover:text-slate-600">
            Terms
          </a>
          <a href="#" className="hover:text-slate-600">
            Privacy
          </a>
        </nav>
      </div>
    </footer>
  );
}
