# SyntheticLab

**Understand your potential customers. Experiment with your product ideas. Make better decisions before you build.**

SyntheticLab is an AI-powered product research and simulation platform. Founders and product teams describe a
product, generate synthetic customer profiles with Gemini, run research experiments against them, and get an
evidence-linked report plus a real-world validation plan.

```
Create project → Generate synthetic users → Create experiment → Run AI simulation → Analyse results → Report → Decisions
```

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
9. **Logged-in pages (including Google/GitHub login)**: in the website card, *Record test login* opens a browser
   window on the computer running `npm run worker`. Sign in there with a **dedicated test account**, then click
   *Save session*. Alternatively, upload a Playwright session file
   (`npx playwright codegen --save-storage=auth.json <site>`). Only the site's own cookies are kept, encrypted
   with `SYNTHETICLAB_SESSION_KEY`, for at most 7 days. Tick *Start logged in* on a usability test. Each participant
   gets its own copy of the session, and all act as the same test account. Google or GitHub may still refuse
   sign-in in an automated window; if so, use the session-file route with your normal browser profile.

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
real Chromium on the fixture site, a denied "Delete account" click, masked passwords, evidence-linked findings). `test:live` is the only suite that calls Gemini.

## Deployment

1. **Database.** Create a Supabase project, then `npx supabase link --project-ref <ref>` and `npx supabase db push`.
   In Auth settings, set the site URL to your domain and enable email confirmation.
2. **App.** Deploy to Vercel (or any Node host) with the environment variables above. Keep
   `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` server-only.
3. **Background work.** Runs execute in `after()` on the server and persist every step, so a run survives the
   browser closing and resumes after a restart. On serverless platforms set `maxDuration` to fit your plan (the
   run routes request 800s) or move `processRun()` to a queue worker; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
4. The AI rate limiter is in-memory per instance; use a shared store for multi-instance deployments.
5. **Browser worker.** Deploy `Dockerfile.worker` as a separate service (it never shares a process with the web
   app). It needs the Supabase URL, service-role key and Gemini key. Run several for more throughput; jobs are
   claimed with `FOR UPDATE SKIP LOCKED` and a stalled worker's run is picked up by another after 2 minutes.
   Give it network egress only to the internet (no access to your private network), as defence in depth on top
   of the built-in URL guard.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, data model, AI pipeline and reliability measures.
