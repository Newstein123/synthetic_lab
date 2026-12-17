import Link from "next/link";
import { MarketingFooter, MarketingHeader } from "../chrome";
import { BASE } from "@/app/sandbox/invoicepro/paths";

export const metadata = { title: "Plans" };

const PLANS = [
  { name: "Starter", price: "$0", note: "Free forever", features: ["3 invoices per month", "1 user", "Email support"] },
  { name: "Pro", price: "$19", note: "per month", features: ["Unlimited invoices", "Automatic reminders", "Custom branding"] },
  { name: "Business", price: "$49", note: "per month", features: ["Everything in Pro", "5 users", "Accounting exports"] },
];

export default function PlansPage() {
  return (
    <>
      <MarketingHeader />
      <main className="mx-auto max-w-6xl px-6 py-16">
        <h1 className="text-center text-4xl font-bold text-slate-900">Plans & pricing</h1>
        <p className="mt-3 text-center text-slate-500">Simple monthly pricing. Cancel anytime.</p>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.name} className="rounded-xl border border-slate-200 p-8">
              <h2 className="text-lg font-semibold">{p.name}</h2>
              <p className="mt-4 text-4xl font-bold text-slate-900">{p.price}</p>
              <p className="text-sm text-slate-500">{p.note}</p>
              <ul className="mt-6 space-y-2 text-sm text-slate-600">
                {p.features.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>
              <Link href={`${BASE}/signup`} className="mt-8 block rounded-md border border-teal-600 py-2 text-center text-sm font-medium text-teal-700">
                Get started
              </Link>
            </div>
          ))}
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}
