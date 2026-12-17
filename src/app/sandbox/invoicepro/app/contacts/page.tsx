"use client";

import { useState } from "react";
import { save, useSandbox } from "../../store";

export default function ContactsPage() {
  const contacts = useSandbox()?.contacts ?? [];
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">Contacts</h1>
      <form
        className="mt-6 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          save((st) => ({ ...st, contacts: [...st.contacts, { id: crypto.randomUUID(), name, email }] }));
          setName("");
          setEmail("");
        }}
      >
        <input placeholder="Name" className="rounded-md border border-slate-300 px-3 py-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder="Email" className="rounded-md border border-slate-300 px-3 py-2 text-sm" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="rounded-md bg-teal-600 px-4 py-2 text-sm text-white">Add contact</button>
      </form>
      <ul className="mt-6 divide-y text-sm">
        {contacts.map((c) => (
          <li key={c.id} className="py-2">
            {c.name} <span className="text-slate-400">{c.email}</span>
          </li>
        ))}
        {contacts.length === 0 && <li className="py-2 text-slate-400">No contacts yet.</li>}
      </ul>
    </div>
  );
}
