"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MarketingHeader } from "../chrome";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { load, save } from "../store";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const { user } = load();
    if (!user || user.email !== email || user.password !== password) {
      setError("Email or password is incorrect.");
      return;
    }
    save((s) => ({ ...s, signedIn: true }));
    router.push(`${BASE}/app`);
  }

  return (
    <>
      <MarketingHeader />
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-2xl font-bold text-slate-900">Sign in</h1>
        {error && (
          <div role="alert" className="mt-6 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Email
            <input type="email" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input type="password" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="w-full rounded-md bg-teal-600 py-2.5 text-sm font-medium text-white">
            Sign in
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          New here? <Link href={`${BASE}/signup`} className="text-teal-700">Start free trial</Link>
        </p>
      </main>
    </>
  );
}
