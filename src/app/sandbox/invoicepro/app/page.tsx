"use client";

import { useSandbox } from "../store";

export default function AppHome() {
  const state = useSandbox();
  if (!state) return null;
  const first = state.user?.name.split(" ")[0] ?? "there";
  const issued = state.documents.filter((d) => d.type === "invoice" && d.status === "issued");
  const outstanding = issued.reduce((n, d) => n + d.quantity * d.rate, 0);
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-slate-900">Welcome, {first}</h1>
      <p className="mt-1 text-sm text-slate-500">Here&apos;s how your business is doing.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ["Outstanding", `$${outstanding.toFixed(2)}`],
          ["Paid this month", "$0.00"],
          ["Documents", String(state.documents.length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-100 p-5">
            <div className="text-xs text-slate-500">{k}</div>
            <div className="mt-1 text-2xl font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-8 rounded-xl border border-slate-100 p-5">
        <h2 className="font-semibold">Getting started</h2>
        <ul className="mt-3 space-y-1 text-sm text-slate-500">
          <li>• Add your company details in Settings</li>
          <li>• Add your first contact</li>
          <li>• Send your first billing document</li>
        </ul>
      </div>
    </div>
  );
}
