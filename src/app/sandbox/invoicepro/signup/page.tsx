"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MarketingHeader } from "../chrome";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { save } from "../store";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", company: "", terms: false });
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setField(null);
    if (!form.name.trim()) return (setError("Please enter your name."), setField("name"));
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return (setError("Please enter a valid email."), setField("email"));
    // Usability flaw (intentional): rules are only in tiny helper text; the error is vague.
    if (form.password.length < 8 || !/\d/.test(form.password)) return (setError("Invalid password."), setField("password"));
    if (!form.terms) return (setError("You must accept the terms."), setField("terms"));
    save((s) => ({ ...s, user: { name: form.name, email: form.email, password: form.password, company: form.company }, signedIn: true }));
    router.push(`${BASE}/app`);
  }

  const input = (id: string) =>
    `mt-1 w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-teal-500 ${field === id ? "border-red-400" : "border-slate-300"}`;

  return (
    <>
      <MarketingHeader />
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-2xl font-bold text-slate-900">Create your account</h1>
        <p className="mt-1 text-sm text-slate-500">14-day free trial. No credit card required.</p>
        {error && (
          <div role="alert" className="mt-6 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <label className="block text-sm font-medium">
            Full name
            <input className={input("name")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Work email
            <input type="email" className={input("email")} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input type="password" className={input("password")} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <span className="mt-1 block text-[10px] font-normal text-slate-300">8+ characters incl. a number</span>
          </label>
          <label className="block text-sm font-medium">
            Company <span className="font-normal text-slate-400">(optional)</span>
            <input className={input("company")} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />
            I agree to the terms
          </label>
          <button type="submit" className="w-full rounded-md bg-teal-600 py-2.5 text-sm font-medium text-white hover:bg-teal-700">
            Continue
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account? <Link href={`${BASE}/login`} className="text-teal-700">Sign in</Link>
        </p>
      </main>
    </>
  );
}
