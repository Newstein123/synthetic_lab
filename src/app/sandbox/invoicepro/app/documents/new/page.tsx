"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { save, useSandbox, type Doc } from "../../../store";

const NEW_CLIENT = "__new__";

export default function NewDocumentPage() {
  const router = useRouter();
  const contacts = useSandbox()?.contacts ?? [];
  // Usability flaw (intentional): defaults to Quote even though users mostly create invoices.
  const [type, setType] = useState<Doc["type"]>("quote");
  const [client, setClient] = useState("");
  const [newClient, setNewClient] = useState({ name: "", email: "" });
  const [item, setItem] = useState({ description: "", quantity: "1", rate: "" });
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(status: Doc["status"]) {
    setError(null);
    let clientName = contacts.find((c) => c.id === client)?.name ?? "";
    if (client === NEW_CLIENT) clientName = newClient.name.trim();
    if (!clientName) return setError("Select a client.");
    if (!item.description.trim()) return setError("Add a description.");
    const rate = Number(item.rate);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(quantity) || quantity <= 0) return setError("Enter a valid quantity and rate.");
    // Usability flaw (intentional): strict dd.mm.yyyy format, only hinted via placeholder.
    if (due && !/^\d{2}\.\d{2}\.\d{4}$/.test(due)) return setError("Invalid date.");

    const state = save((s) => {
      const contactsNext =
        client === NEW_CLIENT ? [...s.contacts, { id: crypto.randomUUID(), name: clientName, email: newClient.email }] : s.contacts;
      const prefix = type === "invoice" ? "INV" : "QUO";
      const n = s.documents.filter((d) => d.type === type).length + 1;
      const doc: Doc = {
        id: `${type[0]}-${String(n).padStart(4, "0")}`,
        number: `${prefix}-${String(n).padStart(4, "0")}`,
        type,
        status,
        client: clientName,
        description: item.description,
        quantity,
        rate,
        due,
        created_at: new Date().toISOString(),
      };
      return { ...s, contacts: contactsNext, documents: [...s.documents, doc] };
    });
    router.push(`${BASE}/app/documents/${state.documents.at(-1)!.id}`);
  }

  const field = "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">New document</h1>
      {error && (
        <div role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Document type
          <select className={field} value={type} onChange={(e) => setType(e.target.value as Doc["type"])}>
            <option value="quote">Quote</option>
            <option value="invoice">Invoice</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Client
          <select className={field} value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">{contacts.length ? "Choose…" : ""}</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={NEW_CLIENT}>+ Add new client</option>
          </select>
        </label>
      </div>
      {client === NEW_CLIENT && (
        <div className="mt-4 grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Client name
            <input className={field} value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Client email
            <input className={field} value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} />
          </label>
        </div>
      )}
      <h2 className="mt-8 text-sm font-semibold text-slate-900">Line item</h2>
      <div className="mt-2 grid gap-4 sm:grid-cols-[1fr_100px_120px]">
        <label className="block text-sm font-medium">
          Description
          <input className={field} value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
        </label>
        <label className="block text-sm font-medium">
          Quantity
          <input className={field} inputMode="decimal" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: e.target.value })} />
        </label>
        <label className="block text-sm font-medium">
          Rate
          <input className={field} inputMode="decimal" value={item.rate} onChange={(e) => setItem({ ...item, rate: e.target.value })} />
        </label>
      </div>
      <label className="mt-4 block max-w-xs text-sm font-medium">
        Due date
        <input className={field} placeholder="dd.mm.yyyy" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <div className="mt-8 flex gap-3">
        <button onClick={() => submit("draft")} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium">
          Save
        </button>
        <button onClick={() => submit("issued")} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white">
          Issue
        </button>
      </div>
    </div>
  );
}
