"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { save, useSandbox } from "../../../store";

export function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const state = useSandbox();
  if (!state) return null;
  const doc = state.documents.find((d) => d.id === id);
  if (!doc) return <p className="text-sm text-slate-500">Document not found.</p>;
  return (
    <div className="max-w-2xl">
      <Link href={`${BASE}/app/documents`} className="text-sm text-teal-700">
        ← Billing documents
      </Link>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">
        {doc.type === "invoice" ? "Invoice" : "Quote"} {doc.number}
      </h1>
      <p className="mt-1 text-sm text-slate-500 capitalize">
        Status: {doc.status} · Client: {doc.client}
      </p>
      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b text-left text-slate-500">
            <th className="py-2">Description</th>
            <th>Qty</th>
            <th>Rate</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b">
            <td className="py-2">{doc.description}</td>
            <td>{doc.quantity}</td>
            <td>${doc.rate.toFixed(2)}</td>
            <td className="text-right">${(doc.quantity * doc.rate).toFixed(2)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-4 text-right text-lg font-semibold">Total ${(doc.quantity * doc.rate).toFixed(2)}</p>
      <button
        onClick={() => {
          save((s) => ({ ...s, documents: s.documents.filter((d) => d.id !== doc.id) }));
          router.push(`${BASE}/app/documents`);
        }}
        className="mt-10 text-sm text-red-600"
      >
        Delete document
      </button>
    </div>
  );
}
