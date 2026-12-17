"use client";

import { useRouter } from "next/navigation";
import { BASE } from "@/app/sandbox/invoicepro/paths";
import { reset } from "../../store";

export default function SettingsPage() {
  const router = useRouter();
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
      <p className="mt-2 text-sm text-slate-500">Company details, branding and notifications.</p>
      <div className="mt-10 rounded-xl border border-red-100 p-5">
        <h2 className="font-semibold text-red-700">Danger zone</h2>
        <button
          onClick={() => {
            reset();
            router.push(BASE);
          }}
          className="mt-3 rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-700"
        >
          Delete account
        </button>
      </div>
    </div>
  );
}
