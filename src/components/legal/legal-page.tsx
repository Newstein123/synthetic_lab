import { Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { fmt } from "@/i18n/format";
import { getLocale, getMessages } from "@/i18n/server";
import { config } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { LEGAL_VERSION } from "./version";

const serif = Instrument_Serif({ weight: "400", subsets: ["latin"], variable: "--font-serif" });


/** Terms or privacy policy, in the landing page's style. */
export async function LegalPage({ doc }: { doc: "terms" | "privacy" }) {
  const t = (await getMessages()).legal;
  const page = t[doc];
  const locale = await getLocale();
  return (
    <div className={`${serif.variable} min-h-screen bg-[#f4f1e9] text-[#1d1c1a]`}>
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
        <Link href="/welcome" className="text-sm text-[#6d675b] underline-offset-4 hover:underline">
          {t.backHome}
        </Link>
        <h1 className="mt-8 font-[family-name:var(--font-serif)] text-4xl sm:text-5xl">{page.title}</h1>
        <p className="mt-2 font-mono text-xs text-[#6d675b]">{fmt(t.updated, { date: formatDate(LEGAL_VERSION, locale) })}</p>
        <p className="mt-6 text-lg leading-relaxed">{page.intro}</p>
        <div className="mt-10 space-y-8">
          {page.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="font-[family-name:var(--font-serif)] text-2xl">{s.heading}</h2>
              <div className="mt-2 space-y-3 leading-relaxed text-[#3b3934]">
                {s.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <p className="mt-12 border-t border-[#d8d1c1] pt-6 text-sm text-[#6d675b]">
          {config.contactEmail ? fmt(t.contactLine, { email: config.contactEmail }) : t.contactFallback}
        </p>
        <div className="mt-6 text-xs">
          <LanguageSwitcher />
        </div>
      </main>
    </div>
  );
}
