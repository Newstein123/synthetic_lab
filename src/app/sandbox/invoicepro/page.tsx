import Link from "next/link";
import { MarketingFooter, MarketingHeader } from "./chrome";
import { BASE } from "@/app/sandbox/invoicepro/paths";

export default function InvoiceProHome() {
  return (
    <>
      <MarketingHeader />
      <main>
        <section className="mx-auto max-w-6xl px-6 py-24 text-center">
          <h1 className="text-5xl font-bold tracking-tight text-slate-900">Get paid faster.</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-500">
            Beautiful invoices, automatic reminders and simple bookkeeping for freelancers and small businesses.
          </p>
          <Link href={`${BASE}/signup`} className="mt-8 inline-block rounded-md bg-teal-600 px-6 py-3 font-medium text-white hover:bg-teal-700">
            Start free trial
          </Link>
        </section>
        <section id="features" className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-3">
          {[
            ["Professional documents", "Create invoices and quotes with your branding in seconds."],
            ["Automatic reminders", "Polite nudges go out when payments are overdue."],
            ["Clear overview", "See outstanding and paid amounts at a glance."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-slate-100 p-6">
              <h3 className="font-semibold text-slate-900">{t}</h3>
              <p className="mt-2 text-sm text-slate-500">{d}</p>
            </div>
          ))}
        </section>
        <section id="customers" className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-2xl font-semibold text-slate-900">Loved by 12,000+ small businesses</h2>
          <p className="mt-3 max-w-2xl text-slate-500">
            “InvoicePro cut our billing time in half.” — a very happy (fictional) customer
          </p>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
