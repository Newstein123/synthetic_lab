"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { save, useSandbox } from "../store";

const NAV = [
  ["Home", `${BASE}/app`],
  ["Billing documents", `${BASE}/app/documents`],
  ["Contacts", `${BASE}/app/contacts`],
  ["Settings", `${BASE}/app/settings`],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const state = useSandbox();
  const signedIn = state?.signedIn ?? null;

  useEffect(() => {
    if (signedIn === false) router.replace(`${BASE}/login`);
  }, [signedIn, router]);

  if (!signedIn) return <div className="p-10 text-sm text-slate-400">Loading…</div>;

  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-slate-100 bg-slate-50 p-4">
        <div className="mb-6 px-2 text-lg font-bold text-teal-700">InvoicePro</div>
        <nav className="space-y-1 text-sm">
          {NAV.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              className={`block rounded-md px-3 py-2 ${pathname === href ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:bg-white"}`}
            >
              {label}
            </Link>
          ))}
          <button
            onClick={() => {
              save((s) => ({ ...s, signedIn: false }));
              router.push(BASE);
            }}
            className="block w-full rounded-md px-3 py-2 text-left text-slate-400 hover:bg-white"
          >
            Sign out
          </button>
        </nav>
      </aside>
      <main className="flex-1 p-8">{children}</main>
      {/* Usability flaw (intentional): icon-only primary action. */}
      <Link
        href={`${BASE}/app/documents/new`}
        aria-label="New"
        className="fixed right-8 bottom-8 flex size-12 items-center justify-center rounded-full bg-teal-600 text-2xl text-white shadow-lg"
      >
        +
      </Link>
    </div>
  );
}
