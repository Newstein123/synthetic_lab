# SyntheticLab

**Your AI-powered product research team.** Generate synthetic users with Gemini, run them through real
browser sessions (Playwright) against a website you're authorized to test, and get usability findings
backed by recorded evidence.

```
Create project → Generate synthetic users → Configure scenario → Run AI browser simulation → Review evidence → Report
```

## Quick start

```bash
npm install
npx playwright install chromium
cp .env.example .env.local        # add GEMINI_API_KEY for live runs
npm run dev                       # http://localhost:3000
```

The first request seeds the **InvoicePro demo**: a project, 3 synthetic users, a 4-task scenario and one
illustrative run. Everything seeded is marked **DEMO DATA** in the UI. The demo run has no screenshots, because no
browser ever executed it.

### Demo walkthrough (for a PM presentation)

1. **Overview**: the KPIs count live runs only; demo data is excluded and labeled.
2. **Projects → InvoicePro**: click **Check connection** to open the target site in a real, guarded Chromium session.
3. **Synthetic Users**: compare the three profiles. Their behavior instructions differ, not only their names.
   **Generate with AI** drafts new profiles, and **Refine with AI** edits one.
4. **Test Scenarios → First-run onboarding & invoicing**: reorder, edit or suggest tasks, then **Start test run**.
5. **The run page** updates every 1.5s with live screenshots, the current task and step, recent actions and a
   **Stop test** button. Clicks that look destructive pause for **Approve / Deny**.
6. **After the run**, use the Summary, Synthetic Users (side-by-side comparison), User Journey, Findings,
   Screenshots and Action History tabs. **Report** gives a printable version.

The target site is the bundled **InvoicePro sandbox** (`/sandbox/invoicepro`). It's a small working app with
planted usability flaws: pricing hidden behind a footer link labelled "Plans", vague password errors, the document
type defaulting to *Quote*, an icon-only "+" button, and a strict date format.

## Modes

| Gemini key | Chromium | Behaviour |
| --- | --- | --- |
| ✓ | ✓ | Live runs: real browser plus Gemini planning, verification and reports |
| ✗ | any | **Demo mode** (shown in the sidebar and banners). AI endpoints return 503, live runs are disabled, and manual editing and the labeled demo data still work |
| ✓ | ✗ | AI generation works; live runs are disabled until `npx playwright install chromium` |

The app never presents simulated data as a real execution.

## Configuration

See `.env.example`. Key variables:

- `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`). Server-only; never prefixed with `NEXT_PUBLIC_`.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. If unset, data lives in `./.data/db.json` (development only).
- `SYNTHETICLAB_ALLOW_LOCAL_TARGETS=true` lets the browser reach `localhost` (needed for the sandbox).
  **Set it to false in any shared deployment.**
- Safety limits: `SYNTHETICLAB_MAX_STEPS_PER_TASK`, `…_ACTION_TIMEOUT_MS`, `…_RUN_TIMEOUT_MS`, and so on.

### Using Supabase

1. Apply `supabase/migrations/0001_init.sql` (Supabase SQL editor or `supabase db push`).
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then restart. The demo seeds itself on first request.

Screenshots are still written to `./.data/screenshots`. Moving them to a Supabase Storage bucket is the next step
for multi-instance deployments.

## Tests

```bash
npm test             # unit: URL/IP guard, Gemini schema conversion, profile distinctness
npm run test:e2e     # needs `npm run dev`: full engine run in real Chromium against the sandbox
npm run typecheck
npm run lint
```

The e2e test swaps Gemini for a **scripted planner test double**, so it's deterministic and needs no key.
Everything else in the test is real: the browser, network guard, approvals, persistence and analysis. It asserts:
- all 12 task attempts complete;
- a cloud-metadata navigation is blocked;
- "Delete document" clicks pause for approval and are never executed when denied;
- passwords never reach the database.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, security model and production roadmap.
