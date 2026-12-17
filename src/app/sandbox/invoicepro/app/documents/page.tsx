"use client";

import Link from "next/link";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { useSandbox } from "../../store";

export default function DocumentsPage() {
  const docs = useSandbox()?.documents;
  if (!docs) return null;
  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Billing documents</h1>
        <Link href={`${BASE}/app/documents/new`} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white">
          New document
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-500">Invoices and quotes you have created.</p>
      {docs.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
          No invoices or quotes yet.
        </p>
      ) : (
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-slate-500">
              <th className="py-2">Number</th>
              <th>Client</th>
              <th>Status</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id} className="border-b">
                <td className="py-2">
                  <Link href={`${BASE}/app/documents/${d.id}`} className="text-teal-700">
                    {d.number}
                  </Link>
                </td>
                <td>{d.client}</td>
                <td className="capitalize">{d.status}</td>
                <td className="text-right">${(d.quantity * d.rate).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
