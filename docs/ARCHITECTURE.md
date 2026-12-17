# Architecture

One Next.js 16 app (App Router, Cache Components). Server components read through a repository layer; client
components mutate through `/api/*` route handlers. Browser automation and AI calls run only on the server.

```
src/
  app/(platform)/…            Dashboard UI: overview, projects, synthetic-users, scenarios, runs, reports, settings
  app/api/…                   Route handlers (zod-validated input, errors mapped by lib/http.ts)
  app/sandbox/invoicepro/…    Bundled demo target app (deliberately imperfect)
  lib/db/                     Row types, DataStore interface, JSON store, Supabase store, demo seed
  lib/repo/                   Domain queries/mutations (projects, synthetic users, scenarios, runs)
  lib/ai/                     Gemini client + one module per AI service; prompts in lib/ai/prompts/
  lib/browser/                Guarded Playwright session, observation extraction, action schema/validation/execution
  lib/runner/                 Run engine + in-process registry (stop / approvals)
  lib/analysis/               Deterministic signals, metrics, analysis orchestration
  lib/security/url-guard.ts   Egress policy (schemes, DNS → IP ranges, metadata, domain allow-list)
supabase/migrations/          PostgreSQL schema
```

## AI services (`lib/ai`)

Every call goes through `generateStructured()`:
1. The zod schema is converted to Gemini's `responseJsonSchema`, with keywords Gemini doesn't support stripped.
2. The response is validated with the **same** zod schema.
3. On invalid output there is one corrective retry, with the validation error fed back to the model.

| Service | Module | Notes |
| --- | --- | --- |
| Synthetic user generation | `persona-service.ts` | Enforces distinct archetypes, traits and *behavior instructions* (Jaccard similarity check) |
| Synthetic user customization | `persona-service.ts` | Applies a researcher instruction to one profile |
| Task generation | `task-service.ts` | Goal-oriented tasks with observable completion conditions |
| Browser action planning | `browser-agent.ts` | Input: persona, task, history, element list and screenshot. Output: one flat action JSON |
| Browser observation analysis | `browser-agent.ts` | An independent verifier checks every "completed" claim against the page |
| Usability report generation | `report-service.ts` | Findings must cite recorded action refs. Unknown refs trigger a retry, and findings without evidence are dropped |

## Run loop (`lib/runner/engine.ts`)

For each synthetic user (up to 2 in parallel, each in its own `BrowserContext`) and each task, in order:

```
observe page → screenshot (saved as evidence) → Gemini plans one action → validate
   ├─ invalid → recorded as "rejected"; three in a row fails the task
   ├─ finish(completed) → verifier checks the page → completed, or "rejected" and the loop continues
   ├─ looks destructive → session waits for human Approve/Deny (times out to Deny)
   └─ execute via element handle → settle (load, route change, network idle, quiet DOM) → record outcome
until completion, give-up, step limit, stop, or run timeout
```

After all sessions finish, the engine computes metrics, runs analysis, and sets the final status. If the server
restarts, runs left "running" are marked *interrupted* on their next read.

## Evidence vs. interpretation

- **Observed**: actions, outcomes, URLs, errors and screenshots recorded by the engine, plus deterministic
  findings from `lib/analysis/signals.ts` (task failures, repeated actions, back-and-forth navigation, long paths,
  interaction errors).
- **AI interpretation**: the planner's reasoning and persona confusion notes, and the report's interpretation and
  recommendations. These are labeled separately in the UI. AI-written evidence summaries carry
  `observed_source: "ai_summary"` and link to the underlying trace.
- **Demo**: seeded rows have `is_demo` / `mode: "demo"` and are labeled everywhere.

## Security model

- **Authorization.** Projects require an explicit authorization confirmation, and every navigation is limited to
  the authorized domains (subdomains included).
- **Network guard.** Every request, including WebSockets, passes `checkUrl`:
  - http(s) only, with no embedded credentials;
  - DNS is resolved, and private, link-local, CGNAT, reserved and multicast ranges are blocked;
  - cloud metadata hosts and IPs are always blocked;
  - loopback is allowed only with `SYNTHETICLAB_ALLOW_LOCAL_TARGETS`.
- **Redirects.** Top-level navigations are fetched with `maxRedirects: 0`, and each hop is validated before the
  response is fulfilled. Chrome's own local-network heuristic is disabled because it misfires on fulfilled
  documents; our guard is stricter.
- **Isolation.** Each session gets a fresh context: no shared storage, service workers blocked, downloads
  disabled, popups closed, dialogs dismissed, and file uploads impossible because no action exists for them.
- **Constrained actions.** There are 8 action types. Targets must be `data-sl-id` handles from the current
  observation. There are no selectors or scripts from the model, and payment fields are refused.
- **Human approval** is required for clicks whose labels look destructive or financial.
- **Limits.** Steps per task, action and navigation timeouts, a run timeout, and a cap on users per run.
- **Data hygiene.**
  - Generated `example.test` identities are used; never real credentials.
  - Typed passwords are masked before storage.
  - API keys exist only in server env vars and never enter the page under test.
  - Sessions send an `X-SyntheticLab-Test: 1` header.

## Production roadmap

- **Supabase Auth.** Replace the single workspace owner with real users and add per-owner RLS policies.
- **BullMQ + Redis workers** for runs: move `startRun`'s background execution into a job, keep stop and approval
  in Redis pub/sub, and scale browser workers separately from the web tier.
- **Screenshots** in Supabase Storage with signed URLs.
- **DNS pinning** (resolve once and connect by IP) to close the DNS-rebinding window between the check and the
  browser's own lookup.
- **Optional login flows** with per-project test credentials kept in a secrets store.
