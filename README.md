# SyntheticLab

**Watch AI testers try your website before your users do.**

SyntheticLab runs AI usability tests on live websites. You describe your customers and the tasks they come to do;
AI testers based on them try those tasks in a real browser, and you get a ranked list of the issues that got in
their way, with screenshots and a replay of every attempt.

```
Create project → Add the website to test → Create AI testers → Set up a test → Run it → Issues report → Decisions
```

The interview-style experiments (problem discovery, concept, feature, pricing and messaging research) are still in
the code but hidden by default; `SYNTHETICLAB_RESEARCH_TYPES=true` offers them again. Existing ones always open.

> Synthetic users are AI simulations, not real customers. SyntheticLab labels every synthetic artefact, separates
> observations from AI interpretation, and never presents simulated findings as verified market research.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind 4 · shadcn/ui (Base UI) · Lucide · Recharts ·
Google Gen AI SDK (Gemini, structured JSON output) · Supabase (Postgres, Auth, Row Level Security) · Zod · Vitest ·
Playwright.

## Running locally

Prerequisites: Node 20+ (22 recommended), Docker (for the local Supabase stack).

```bash
npm install
npm run db:start                 # local Supabase (ports 55420-55429, applies migrations) + MailHog
npx supabase status              # copy API URL, anon key and service_role key
cp .env.example .env.local       # fill in the Supabase values and GEMINI_API_KEY
npm run dev                      # http://localhost:3000
npx playwright install chromium  # once, for usability tests
npm run worker                   # browser worker for usability tests (separate terminal)
WORKER_HEADED=true npm run worker  # same, but shows the real browser windows
```

Sign up at `/signup`, then open the confirmation email in **MailHog at http://localhost:8025** and click the link.
Supabase Studio is at http://127.0.0.1:55423.

### Email (MailHog)

Email confirmation is required. In local development Supabase Auth sends every auth email to MailHog
(`docker-compose.yml`): SMTP on `localhost:1025`, inbox at http://localhost:8025. A small `mailhog-relay` container
shares the Supabase auth container's network, because Go's SMTP client only sends credentials over plain SMTP to
`localhost`. If you restart Supabase on its own, run `npm run mail:start` to reattach the relay.
`npm run db:start` / `db:stop` handle both. For production, replace `auth.email.smtp` in `supabase/config.jsonc`
(or the hosted project's SMTP settings) with a real provider and lower `auth.rate_limit.email_sent`.

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | Public anon key (data is protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Used only by the background simulation worker |
| `GEMINI_API_KEY` | **server only** | Enables persona generation, simulation, analysis and reports |
| `GEMINI_MODEL` | server | Defaults to `gemini-2.5-flash` |
| `AI_PROVIDER=mock` | server, testing | Deterministic mock instead of Gemini (labelled "Mock AI" everywhere) |
| `SYNTHETICLAB_*` | server | Optional limits, see `.env.example` |

### Modes

| Configuration | Behaviour |
| --- | --- |
| `GEMINI_API_KEY` set | Live mode: all AI features use Gemini |
| No key | AI actions are disabled with an explanation; manual personas, experiments, decisions and the demo still work |
| `AI_PROVIDER=mock` | Testing mode: deterministic template output, runs and personas labelled **Mock AI / Demo data** |

**Demo data.** *Load InvoicePro demo* (Overview, Projects or Settings) adds a pre-written example project with
three personas, an experiment, a completed run, findings, a report and decisions. Every row is marked `is_demo`
and shown with a **Demo data** badge; the run's model is `demo-prewritten`, so it is never presented as Gemini
output. *Settings → Remove demo data* deletes it.

## Using it (PM walkthrough)

1. **Projects → New project**: e.g. *InvoicePro*, "An invoicing SaaS for freelancers and small businesses",
   target market Southeast Asia.
2. **Synthetic Users → Generate with AI**: review the drafts (overlap warnings shown), select and save. Edit any
   profile; each change creates a new version. *Regenerate draft* produces a proposal you must save explicitly.
3. **Research Experiments → New**: pick a type (Problem Discovery, Concept Evaluation, Feature Preference, Pricing
   Exploration, Messaging & Positioning). Template questions load automatically; *Suggest with AI* drafts
   alternatives. Select participants and save the draft. Optionally add up to 6 **screens and mockups**
   (PNG/JPEG/WebP, 5 MB): participants see them with every question and cite them as S1, S2… Then
   *Save and start simulation*.
4. **Simulation run**: live progress from the database; you can leave the page. *Cancel run* stops before the next
   model call. Findings show Observation / AI interpretation / Recommendation, and evidence chips open the stored
   responses. *Create decision* turns a finding into an action.
5. **Report**: 13 sections, charts, evidence appendix, limitations, validation plan. *Print / PDF* exports it.
6. **Decision Center**: track actions (Not started / In progress / Completed).
7. **Run again** on the experiment to check stability; the run page compares it with the previous run.
8. **Usability test (live website)**: on the project page, *Set test website* (start URL, allowed domains, and
   an explicit authorization confirmation). Create an experiment of type *Usability Test*: each task has a
   completion condition. With `npm run worker` running, synthetic participants use the site in an isolated
   Chromium session. The run page shows a live screenshot per participant and asks you to **Approve / Deny**
   risky clicks (delete, pay, cancel…). Every attempt records its steps and screenshots, and findings link to
   them.
9. **Logged-in pages**: in the website card, name a login (e.g. *Recruiter*), then *Record test login* starts a hidden
   browser on the worker and shows it in the app, where you click and type. Sign in with a **dedicated test account**,
   then click *Save session*. Typed text is encrypted in transit through the database and deleted once applied. Alternatively, upload a Playwright session file
   (`npx playwright codegen --save-storage=auth.json <site>`). Only the site's own cookies are kept, encrypted
   with `SYNTHETICLAB_SESSION_KEY`, for at most 7 days. A project keeps up to 5 named logins, one per role (e.g. *Recruiter*, *Candidate*,
   *Admin*). Tick *Start logged in* on a usability test and pick the login it uses. Each participant
   gets its own copy of the session, and all act as the same test account; a flow across roles is one test per role.
   Every saved login is then **checked**: the worker opens the start page with and without it, compares them, and
   shows *Looks signed in*, *Looks signed out* or *Couldn't tell* with a screenshot (no AI calls; *Check again*
   re-runs it). Email-and-password test accounts without two-step verification work best. Not yet verified: social
   login (Google, Apple, Facebook, GitHub), which may refuse an automated browser or open a popup the login
   browser closes, and logins tied to one device or IP address.
10. **Sites behind bot protection**: the website card shows a secret `X-SyntheticLab-Access` header (sent only to
    the project's own domains), a ready-made Cloudflare rule, and the worker's fixed IP addresses
    (`SYNTHETICLAB_EGRESS_IPS`). Attempts stopped by a bot check are marked *Blocked by site* and left out of the
    usability analysis. The same card can pre-approve risky clicks (checkout, delete) on the owner's own test site.
11. **Usage**: every model call is recorded with its tokens and estimated cost (Settings → Usage, and on each run).
    Monthly limits per account: `SYNTHETICLAB_MONTHLY_AI_BUDGET_USD` and `SYNTHETICLAB_MONTHLY_TASK_ATTEMPTS`.
12. **Demo**: *Load demo projects* adds a recorded copy of a real usability test on Sauce Labs' practice shop
    (screenshots in `public/demo/sauce-demo`) and the pre-written InvoicePro interview study, both labelled as demo.
13. **Flows**: on the project page, *New flow* chains up to 10 usability tests into one journey (e.g. recruiter
    creates and invites → candidate takes the test → recruiter checks the score). Each step uses its own test's
    login. *Run flow* creates every step's run up front (budget and logins are checked once); step 1 starts and
    the rest wait until the previous step ends. With *Stop when a step doesn't complete all its tasks* on, the
    remaining steps are cancelled. Every step keeps its own run and report; the flow run page adds a summary
    with where it broke (task and the tester's final note), the path across roles, the top issues across steps,
    and what's new or fixed since the previous flow run. The summary is built from stored results, with no extra
    AI cost.
14. **Link checks**: *Check links* (project page or sidebar) has the worker crawl the authorized website, as a
    signed-out visitor or with a saved test login, and report broken links, missing images/scripts/styles, links
    it couldn't verify (sign-in, forbidden, rate-limited) and redirect chains of two or more hops, each with the
    pages and link text it was found on. The result is one table of every link checked (green working, red
    broken, amber couldn't verify, grey skipped), with filters, search and clickable links so anyone can confirm
    a result themselves; the CSV export has every link too. No screenshots are stored. Pages on the allowed domains are opened in the guarded
    browser (plus any in `/sitemap.xml`); links to other sites are checked once, never crawled. Forms are never
    submitted and links that would sign out or change data (logout, delete, reset…) are skipped. Limits: up to
    500 pages, `SYNTHETICLAB_LINK_CHECK_MINUTES` (default 10), a pause between pages, 400 external links. No AI.

## Testing

```bash
npm test                    # unit: structured-output parsing, schemas, diversity, validators, rules, run comparison
npm run test:integration    # RLS + ownership against the local Supabase stack (needs db:start)
npm run test:e2e            # Playwright: full acceptance workflow in a real browser (needs db:start)
npm run test:live           # calls real Gemini: every AI service, a screenshot, and the browser agent (~35s)
npm run typecheck
npm run lint
```

The e2e suite starts its own `next dev` on port 3100 with `AI_PROVIDER=mock`, a fixture website on :4173 and a
browser worker with a deterministic mock planner, so it never calls Gemini and can run
next to your dev server on :3000. Sign-up is confirmed through the real email in MailHog. It covers the full 15-step
acceptance workflow (sign up → project → 3 personas → edit → experiment → simulation → persisted responses →
evidence-linked findings → report with limitations and validation plan → decision → revisit) plus cross-user
isolation, unconfirmed accounts and unauthenticated access, plus a full usability test (metadata URL refused,
real Chromium on the fixture site, a denied "Delete account" click, masked passwords, evidence-linked findings). `test:live` and `eval` are the only suites that call Gemini.

### Reliability evaluation

```bash
npm run eval                                   # both suites, 2 repetitions (several hundred Gemini calls)
npm run eval -- --suite browser --reps 1       # one suite
npm run eval -- --only checkout,sauce-sort-problem
```

Runs the real Gemini pipeline against scenarios with known ground truth and writes `eval-results/<time>.json`.
The browser suite uses the product's own task loop (`src/lib/browser/task-agent.ts`) on two sites:

- the local Northwind fixture shop (`tests/fixtures/shop`), with achievable tasks, an impossible task and a
  deliberately broken discount button;
- [Sauce Demo](https://www.saucedemo.com), Sauce Labs' public test-automation site, where `problem_user` has
  documented bugs (sorting does nothing; the checkout's last-name field won't accept typing) and
  `standard_user` is the control.

The result of each attempt is checked against the **real page state** (URL, cart contents, page text), not the
agent's claim. The interview suite runs two product concepts with planted flaws and hand-written personas
through simulation, persona audit, analysis and report. It checks whether the planted issues are found,
whether personas react according to their traits, whether findings are supported by the answers they cite
(LLM judge), whether reports avoid forbidden claims, and stability across repetitions.

Results on 2026-12-17 (gemini-2.5-flash; target ≥ 80% per metric). The interview suite covers all five
interview experiment types: LedgerLite (concept, fintech, Thailand), Pocket Tutor (feature preference,
education, Indonesia), ShiftPlanner (problem discovery, B2B SaaS, UK), FitFuel (pricing, consumer subscription,
US) and CareNote (messaging, healthcare, Australia). The browser suite covers a store, a SaaS app and Sauce Demo.

| Suite | Metric | Result |
|---|---|---|
| Browser (96 attempts, 16 tasks, 3 sites) | Reported outcome matches the real page state | 100% |
| | Achievable tasks completed | 100% |
| | Impossible or broken tasks not claimed as done | 100% |
| | Known defect noticed in the participant's notes | 100% |
| | Same outcome across repetitions | 100% |
| | False success rate | 0% |
| Interview (25 full runs, 5 projects) | Planted concept issues found | 97% |
| | Persona fidelity | 100% |
| | Findings supported by cited answers (LLM judge) | 81% (77–88% between runs) |
| | Findings supported by cited answers (manual review of 57) | 93% |
| | Reports free of percentages and statistical claims | 100% |
| | Planted issues found in every repetition | 91% |

Per project, judged evidence support ranges from 74% (LedgerLite) to 90% (Pocket Tutor); the remaining errors
are mostly small embellishments such as attributing one participant's detail to a group.

The sites and concepts are small and the samples modest, so treat these as regression baselines,
not guarantees. The browser numbers measure the agent's honesty and capability, not real-user behaviour.

## Deployment

Supabase (hosted) for the database and auth, Vercel (or any Node host) for the web app, and an always-on
container for the browser worker (`Dockerfile.worker`). The step-by-step guide covers Supabase auth and SMTP
settings, the secrets for each service, the variables that must not be set in production, Vercel plan limits,
a post-deploy smoke test and the known gaps before a public launch: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, data model, AI pipeline and reliability measures.
