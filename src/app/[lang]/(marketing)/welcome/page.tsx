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
          <p className="mt-6 max-w-xl text-lg text-[#6d675b]">{t.subhead}</p>
          <Link href="/signup" className="mt-8 inline-block rounded-full bg-[#1d1c1a] px-6 py-3 text-[#f4f1e9] hover:bg-black">
            {t.heroCta}
          </Link>
        </section>

        <section className="border-t border-[#d8d1c1] py-14">
          <p className={label}>
            {t.exampleLabel} · {t.exampleSite}
          </p>
          <h2 className={`${heading} mt-3`}>{t.task}</h2>
          <p className="mt-1 text-sm text-[#6d675b]">{t.tester}</p>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ol className="rounded-lg bg-[#1d1c1a] p-5 font-mono text-[13px] leading-relaxed text-[#e9e4d8]">
              {t.steps.map((s, i) => (
                <li key={s.action} className="grid grid-cols-[3.25rem_1fr] py-1.5">
                  <span className="text-[#a59f92]">{s.n}</span>
                  <span>
                    <span className={i === t.steps.length - 1 ? "text-[#f0a07a]" : "text-[#f3dc6b]"}>{s.action}</span>
                    <span className="block text-[#bdb7aa]">{s.thought}</span>
                  </span>
                </li>
              ))}
            </ol>
            <article className="self-start rounded-lg border-2 border-[#1d1c1a] bg-[#fbf9f4] p-5">
              <p className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="text-[#6d675b]">{t.issueLabel}</span>
                <span className="rounded-full bg-[#8a3b1f] px-2 py-0.5 text-[#f4f1e9]">{t.severity}</span>
                <span className="rounded-full border border-[#d8d1c1] px-2 py-0.5 text-[#6d675b]">{t.category}</span>
              </p>
              <h3 className="mt-3 font-[family-name:var(--font-serif)] text-2xl leading-snug">{t.issueTitle}</h3>
              <p className="mt-1 font-mono text-xs text-[#6d675b]">{t.issueMeta}</p>
              <p className="mt-4 border-t border-[#d8d1c1] pt-3 text-sm">
                <span className="font-mono text-xs text-[#8a3b1f]">{t.fixLabel} · </span>
                {t.fix}
              </p>
            </article>
          </div>
          <p className="mt-4 text-xs text-[#6d675b]">{t.exampleNote}</p>
        </section>

        <section className="border-t border-[#d8d1c1] py-14">
          <h2 className={heading}>{t.howTitle}</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-3">
            {t.how.map((step, i) => (
              <li key={step.title}>
                <p className="font-mono text-xs text-[#8a3b1f]">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="mt-2 font-[family-name:var(--font-serif)] text-2xl">{step.title}</h3>
                <p className="mt-2 text-[#6d675b]">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-10 border-t border-[#d8d1c1] py-14 sm:grid-cols-2">
          <div>
            <h2 className={heading}>{t.catchesTitle}</h2>
            <ul className="mt-5 space-y-2">
              {t.catches.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={heading}>{t.missesTitle}</h2>
            <ul className="mt-5 space-y-2 text-[#6d675b]">
              {t.misses.map((item) => (
                <li key={item} className="line-through decoration-[#8a3b1f]/60">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-[#6d675b]">{t.missesNote}</p>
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

      <footer className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 border-t border-[#d8d1c1] px-4 py-6 text-xs text-[#6d675b] sm:px-6">
        <span>{t.footer}</span>
        <nav className="flex items-center gap-4">
          <Link href="/terms" className="underline-offset-4 hover:underline">
            {t.terms}
          </Link>
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            {t.privacy}
          </Link>
          <LanguageSwitcher />
        </nav>
      </footer>
    </div>
  );
}
