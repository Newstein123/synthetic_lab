import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import Link from "next/link";

const serif = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: { absolute: "SyntheticLab: find the holes in your idea before real customers do" },
  description: "AI personas answer your research questions and try your website. Every finding shows the answers behind it.",
};

// Real Gemini output from our test projects, shortened (wording kept).
const ANSWERS = [
  { who: "Jordan, student", quote: "Completely out of the question for me." },
  { who: "Priya, mother of three", quote: "A total non-starter for me, especially with no free trial." },
  { who: "Marcus, tech executive", quote: "Forcing an annual upfront billing… with no free trial is a major roadblock." },
];

const STEPS = [
  { action: "click “Open Menu”", thought: "Let me open the menu to see if there’s a sign-up option." },
  { action: "click “Logout”", thought: "There is no option to create an account or sign up here." },
  { action: "gave up", thought: "I expected a sign-up link." },
];

const IS = ["A fast way to find weak spots in an idea", "A list of what to ask real customers", "Every finding linked to its answers"];
const IS_NOT = ["Real customer data", "Proof anyone will pay", "Statistically significant"];

const label = "font-mono text-xs tracking-wide text-[#6d675b] uppercase";
const heading = "font-[family-name:var(--font-serif)] text-3xl sm:text-4xl";

export default function LandingPage() {
  return (
    <div className={`${serif.variable} min-h-screen bg-[#f4f1e9] text-[#1d1c1a] selection:bg-[#f3dc6b]`}>
      <header className="mx-auto flex max-w-5xl items-baseline justify-between px-4 pt-6 sm:px-6">
        <Link href="/" className="font-[family-name:var(--font-serif)] text-2xl">
          SyntheticLab
        </Link>
        <nav className="flex items-baseline gap-5 text-sm">
          <Link href="/login" className="underline-offset-4 hover:underline">
            Sign in
          </Link>
          <Link href="/signup" className="rounded-full bg-[#1d1c1a] px-4 py-2 text-[#f4f1e9] hover:bg-black">
            Start free
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        <section className="pt-16 pb-16 sm:pt-28 sm:pb-24">
          <h1 className="max-w-4xl font-[family-name:var(--font-serif)] text-5xl leading-[1.02] tracking-tight sm:text-7xl">
            Find the holes in your product idea <em className="text-[#8a3b1f]">before</em> real customers do.
          </h1>
          <p className="mt-6 max-w-lg text-lg text-[#6d675b]">
            AI personas answer your research questions and try your website. Every finding shows the answers behind it.
          </p>
          <Link href="/signup" className="mt-8 inline-block rounded-full bg-[#1d1c1a] px-6 py-3 text-[#f4f1e9] hover:bg-black">
            Start free during the beta
          </Link>
        </section>

        <section className="grid gap-12 border-t border-[#d8d1c1] py-14 lg:grid-cols-2">
          <div>
            <p className={label}>Interview</p>
            <h2 className={`${heading} mt-3`}>“$468 a year, paid upfront?”</h2>
            <ul className="mt-6 space-y-4">
              {ANSWERS.map((a) => (
                <li key={a.who}>
                  <p className="font-[family-name:var(--font-serif)] text-xl leading-snug">“{a.quote}”</p>
                  <p className="mt-0.5 text-sm text-[#6d675b]">{a.who}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 border-t-2 border-[#1d1c1a] pt-3 text-sm">
              <span className="font-mono text-xs text-[#8a3b1f]">FINDING · </span>
              Unanimous rejection of forced annual upfront billing
              <span className="text-[#6d675b]"> · 5 answers cited</span>
            </p>
          </div>

          <div>
            <p className={label}>Usability test</p>
            <h2 className={`${heading} mt-3`}>“Create an account.”</h2>
            <ol className="mt-6 rounded-lg bg-[#1d1c1a] p-5 font-mono text-[13px] leading-relaxed text-[#e9e4d8]">
              {STEPS.map((s, i) => (
                <li key={s.action} className="grid grid-cols-[2rem_1fr] py-1.5">
                  <span className="text-[#a59f92]">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className={i === STEPS.length - 1 ? "text-[#f0a07a]" : "text-[#f3dc6b]"}>{s.action}</span>
                    <span className="block text-[#bdb7aa]">“{s.thought}”</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-[#6d675b]">A real browser, a screenshot at every step.</p>
          </div>

          <p className="text-xs text-[#6d675b] lg:col-span-2">
            Both examples are real AI output from our test projects, shortened. The personas are simulated.
          </p>
        </section>

        <section className="grid gap-10 border-t border-[#d8d1c1] py-14 sm:grid-cols-2">
          <div>
            <h2 className={heading}>What it is</h2>
            <ul className="mt-5 space-y-2">
              {IS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={heading}>What it isn’t</h2>
            <ul className="mt-5 space-y-2 text-[#6d675b]">
              {IS_NOT.map((t) => (
                <li key={t} className="line-through decoration-[#8a3b1f]/60">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mb-16 flex flex-col gap-6 rounded-2xl bg-[#1d1c1a] px-6 py-10 text-[#f4f1e9] sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <h2 className="font-[family-name:var(--font-serif)] text-3xl sm:text-4xl">Free during the beta.</h2>
          <Link
            href="/signup"
            className="self-start rounded-full bg-[#f3dc6b] px-6 py-3 font-medium text-[#1d1c1a] hover:bg-[#f7e590] sm:self-auto"
          >
            Create an account
          </Link>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl border-t border-[#d8d1c1] px-4 py-6 text-xs text-[#6d675b] sm:px-6">
        SyntheticLab by Nexus Code
      </footer>
    </div>
  );
}
