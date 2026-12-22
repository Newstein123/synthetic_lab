import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getMessages } from "@/i18n/server";

const serif = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-serif" });

export async function generateMetadata(): Promise<Metadata> {
  const t = (await getMessages()).landing;
  return { title: { absolute: t.metaTitle }, description: t.metaDescription };
}

const label = "font-mono text-xs tracking-wide text-[#6d675b] uppercase";
const heading = "font-[family-name:var(--font-serif)] text-3xl sm:text-4xl";

export default async function LandingPage() {
  const t = (await getMessages()).landing;
  return (
    <div className={`${serif.variable} min-h-screen bg-[#f4f1e9] text-[#1d1c1a] selection:bg-[#f3dc6b]`}>
      <header className="mx-auto flex max-w-5xl items-baseline justify-between px-4 pt-6 sm:px-6">
        <Link href="/" className="font-[family-name:var(--font-serif)] text-2xl">
          SyntheticLab
        </Link>
        <nav className="flex items-baseline gap-5 text-sm">
          <LanguageSwitcher className="hidden text-[#6d675b] sm:inline-flex" />
          <Link href="/login" className="underline-offset-4 hover:underline">
            {t.signIn}
          </Link>
          <Link href="/signup" className="rounded-full bg-[#1d1c1a] px-4 py-2 text-[#f4f1e9] hover:bg-black">
            {t.startFree}
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        <section className="pt-16 pb-16 sm:pt-28 sm:pb-24">
          <h1 className="max-w-4xl font-[family-name:var(--font-serif)] text-5xl leading-[1.02] tracking-tight sm:text-7xl">
            {t.headlineBefore}
            <em className="text-[#8a3b1f]">{t.headlineEmphasis}</em>
            {t.headlineAfter}
          </h1>
          <p className="mt-6 max-w-lg text-lg text-[#6d675b]">
            {t.subhead}
          </p>
          <Link href="/signup" className="mt-8 inline-block rounded-full bg-[#1d1c1a] px-6 py-3 text-[#f4f1e9] hover:bg-black">
            {t.heroCta}
          </Link>
        </section>

        <section className="grid gap-12 border-t border-[#d8d1c1] py-14 lg:grid-cols-2">
          <div>
            <p className={label}>{t.interview}</p>
            <h2 className={`${heading} mt-3`}>{t.interviewQuestion}</h2>
            <ul className="mt-6 space-y-4">
              {t.answers.map((a) => (
                <li key={a.who}>
                  <p className="font-[family-name:var(--font-serif)] text-xl leading-snug">{a.quote}</p>
                  <p className="mt-0.5 text-sm text-[#6d675b]">{a.who}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 border-t-2 border-[#1d1c1a] pt-3 text-sm">
              <span className="font-mono text-xs text-[#8a3b1f]">{t.findingLabel} · </span>
              {t.finding}
              <span className="text-[#6d675b]"> · {t.answersCited}</span>
            </p>
          </div>

          <div>
            <p className={label}>{t.usabilityTest}</p>
            <h2 className={`${heading} mt-3`}>{t.usabilityTask}</h2>
            <ol className="mt-6 rounded-lg bg-[#1d1c1a] p-5 font-mono text-[13px] leading-relaxed text-[#e9e4d8]">
              {t.steps.map((s, i) => (
                <li key={s.action} className="grid grid-cols-[2rem_1fr] py-1.5">
                  <span className="text-[#a59f92]">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className={i === t.steps.length - 1 ? "text-[#f0a07a]" : "text-[#f3dc6b]"}>{s.action}</span>
                    <span className="block text-[#bdb7aa]">{s.thought}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-[#6d675b]">{t.realBrowser}</p>
          </div>

          <p className="text-xs text-[#6d675b] lg:col-span-2">
            {t.examplesNote}
          </p>
        </section>

        <section className="grid gap-10 border-t border-[#d8d1c1] py-14 sm:grid-cols-2">
          <div>
            <h2 className={heading}>{t.whatItIs}</h2>
            <ul className="mt-5 space-y-2">
              {t.is.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={heading}>{t.whatItIsnt}</h2>
            <ul className="mt-5 space-y-2 text-[#6d675b]">
              {t.isNot.map((t) => (
                <li key={t} className="line-through decoration-[#8a3b1f]/60">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mb-16 flex flex-col gap-6 rounded-2xl bg-[#1d1c1a] px-6 py-10 text-[#f4f1e9] sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <h2 className="font-[family-name:var(--font-serif)] text-3xl sm:text-4xl">{t.freeBeta}</h2>
          <Link
            href="/signup"
            className="self-start rounded-full bg-[#f3dc6b] px-6 py-3 font-medium text-[#1d1c1a] hover:bg-[#f7e590] sm:self-auto"
          >
            {t.createAccount}
          </Link>
        </section>
      </main>

      <footer className="mx-auto flex max-w-5xl items-center justify-between border-t border-[#d8d1c1] px-4 py-6 text-xs text-[#6d675b] sm:px-6">
        {t.footer}
        <LanguageSwitcher />
      </footer>
    </div>
  );
}
