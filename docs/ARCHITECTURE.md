# Architecture

One Next.js 16 app. Server components read data through repositories using the signed-in user's Supabase client,
so **Row Level Security applies to every query**. Client components mutate through zod-validated route handlers.
AI calls run only on the server.

```
src/
  proxy.ts                    Session refresh; redirects signed-out users to /login, 401 for /api
  app/(auth)/                 Login, sign-up
  app/(app)/                  Overview, projects, synthetic-users, experiments, runs, reports, decisions, settings
  app/api/                    Route handlers (errors mapped by lib/http.ts; internal errors never leak)
  lib/ai/                     Gemini client + one module per AI responsibility; prompts/ holds versioned prompts
  lib/research/               Run worker, deterministic rules, diversity checks, run comparison, report types
  lib/repo/                   Data access per domain (projects, personas, experiments, runs, reports, decisions)
  lib/supabase/               Server (user), browser and admin (service-role) clients
  lib/demo/seed.ts            Labelled InvoicePro demo content
supabase/migrations/          Schema, constraints, indexes, RLS
```

## Data model

All tables have UUID keys, timestamps and an `owner_id` that defaults to `auth.uid()`.

| Table | Purpose |
| --- | --- |
| `users` | Profile mirror of `auth.users` (trigger on sign-up) |
| `projects` | Product context: description, industry, market, audience, problem, stage, objectives; `active`/`archived` |
| `synthetic_users` | Editable persona profile with a `version` counter |
| `persona_snapshots` | Immutable copy of a profile version; simulations reference these |
| `research_experiments`, `experiment_questions`, `experiment_participants` | Experiment design |
| `experiment_stimuli` | Screenshots/mockups shown to participants; files in the private `stimuli` bucket under `<owner_id>/<experiment_id>/` |
| `simulation_runs` | One execution: status, progress, provider, model, prompt versions, **frozen experiment config**, heartbeat |
| `simulation_responses` | One persona × question: raw model output, validated fields, flags, attempts, model, prompt version |
| `research_findings` | Observation / interpretation / recommendation + `evidence_response_ids` |
| `research_reports` | 13-section report (jsonb) + limitations, model, prompt version |
| `decision_actions` | Action items linked to findings |

**Ownership integrity.** Child tables reference parents with composite `(parent_id, owner_id)` foreign keys.
Foreign-key checks bypass RLS, so without this a user could attach rows to someone else's project; with it, that
is impossible at the database level. RLS policies are `owner_id = auth.uid()` for all operations, and snapshots
have a restrictive policy that blocks updates.

## AI pipeline

Every call goes through `generateStructured()` in `lib/ai/gemini-client.ts`:

1. The zod schema is converted to Gemini's `responseJsonSchema`, with unsupported keywords stripped.
2. The response is parsed and validated with the same zod schema, then a semantic `check` (for example, evidence
   references must exist).
3. On failure there is one corrective retry with the error fed back; after that an `AiResponseError` is raised.
   Unvalidated output is never returned.
4. The result carries the raw output, model name and prompt version (`id@version`), which are stored.

| Responsibility | Module | Prompt |
| --- | --- | --- |
| Persona generation / explicit regeneration | `persona-generator.ts` | `persona-generation.v1` |
| Experiment question suggestions | `experiment-planner.ts` | `experiment-planning.v1` |
| Research simulation (one persona × one question, with screens) | `simulation-engine.ts` | `simulation.v2` |
| Response evaluation (persona consistency audit) | `response-validator.ts` | `response-evaluation.v2` |
| Research analysis | `research-analyzer.ts` | `research-analysis.v2` |
| Report generation | `report-generator.ts` | `report-generation.v1` |
| Browser action planning / completion verification | `browser-agent.ts` | `browser.v1` (planner, verifier) |

## Stimuli (screens and mockups)

- Uploaded through `POST /api/experiments/:id/stimuli`: the file type is detected from its bytes (PNG, JPEG,
  WebP only), max 5 MB and 6 per experiment, and only while the experiment is still a draft.
- Storage policies restrict each user to their own top-level folder; a check constraint ties every row's path to
  its owner and experiment. Images are shown through short-lived signed URLs.
- A run freezes the list (refs S1…Sn, captions, paths) in `experiment_config`. The worker downloads the images
  once and sends them to Gemini with every simulation call and with the persona-consistency audit, so details
  visible on a screen are not flagged as invented. Responses record `stimulus_refs`; analysis and reports name
  the screens and note that reactions to static images are impressions, not observed behaviour.
- Duplicating an experiment copies its files; deleting experiments, projects or demo data removes them.

## Usability tests (browser worker)

- **Authorization.** A project's test website (`test_url`, `test_allowed_domains`) is saved only with an explicit
  confirmation, and the URL must pass the network guard.
- **Experiment.** Type `usability_test`: each question is a task with a `success_criteria`, plus a step limit.
  A run freezes `target` (URL, domains, step limit) in `experiment_config` and is created with `runner = 'browser'`.
- **Worker** (`src/worker/index.ts`, `npm run worker`). It is separate from the web app and claims runs via
  `claim_browser_run()` (service role only, `FOR UPDATE SKIP LOCKED`, reclaims runs with a heartbeat older than
  2 min). `lib/browser/runner.ts` gives each persona an isolated `BrowserContext` and runs the tasks in order:

  ```
  observe page (elements tagged data-sl-id) → screenshot → browser_steps / browser-shots bucket
    → Gemini plans one action (persona + task + history + elements + screenshot)
    → validate (element must exist; payment fields refused; navigation guarded)
      ├─ finish(completed) → independent verifier checks the page (2 rejections fail the task)
      ├─ looks destructive → pending_approval; reviewer approves/denies in the UI (timeout = deny)
      └─ execute via element handle → settle → record outcome
  until completed, gave up, step limit, cancel or run deadline
  ```

- **Network guard** (`lib/security/url-guard.ts`, `lib/browser/session.ts`). Every request and WebSocket is
  checked: http(s) only, no credentials in URLs, DNS resolved, private/link-local/CGNAT/reserved ranges and cloud
  metadata blocked, loopback only with `SYNTHETICLAB_ALLOW_LOCAL_TARGETS`. Top-level navigations stay inside the
  allowed domains and every redirect hop is validated. Downloads, uploads, pop-ups and dialogs are blocked or
  dismissed, and service workers are disabled.
- **Evidence.** Each persona × task is a `simulation_responses` row (`task_outcome`, steps, narrative, confusion
  notes); `browser_steps` holds every action with its screenshot. Users can read but not write steps. Typed
  passwords are masked, and identities are generated (`…@example.test`).
- **Analysis.** It reuses the run pipeline. Rule findings add task failures, repeated clicks, back-and-forth
  navigation, repeated errors and blocked/denied actions. The AI analysis is told the responses are recorded
  agent behaviour, and the report warns that agent completion rates do not predict real users.

## Saved test logins

- A person signs in once with a dedicated test account, either in a window the worker opens
  (`claim_login_recording`, headed Chromium, any public domain reachable so identity providers work, private
  networks still blocked) or by uploading a Playwright storage-state file.
- Only cookies and local storage for the project's allowed domains are kept (`filterToDomains`).
  Identity-provider cookies are dropped. The state is encrypted with AES-256-GCM
  (`SYNTHETICLAB_SESSION_KEY`, server and worker only) and expires with the earliest cookie, at most 7 days.
- `test_sessions.encrypted_state` has no select or update grant for users (column-level privileges). Only the
  service role reads or writes it.
- Runs with `use_test_session` freeze the flag (never the session) and load and decrypt it at execution time. Each
  persona gets its own context seeded with the state.

## Run lifecycle

```
POST /api/experiments/:id/runs
  → validate limits, freeze persona snapshots + experiment config, create run + one pending item per persona × question
  → 202, then after(): processRun(runId)

processRun (service-role client, every query filtered by owner_id)
  simulate: personas in parallel (concurrency 3); each persona answers its questions in order with its earlier
            answers as context. Per item: claim → call → validate → deterministic flags → save. Up to 3 attempts
            with backoff and a per-call timeout; failures are stored with a safe message. Cancel is checked before
            every call; a 30-minute run deadline applies.
  analyse:  AI persona-consistency audit → repetition flags → rule findings (gaps, failures, data quality)
            → AI findings (refs must exist; findings without evidence are dropped) → report → completed
```

**Durability.** All state is in Postgres. `GET /api/runs/:id` restarts the worker when an active run's heartbeat is
older than `SYNTHETICLAB_STALE_RUN_MS` (default 60s); items left `running` by a dead worker are released. To move
to a queue (BullMQ, Workflow SDK, Supabase queues), call `processRun()` from the job; nothing else changes.

## Reliability and research integrity

| Requirement | Implementation |
| --- | --- |
| Persona consistency | Versioned profiles; immutable snapshots; earlier answers in context; AI audit flags `out_of_character`, `contradiction`, `invented_facts` |
| Never change a persona silently | Simulations take the snapshot as input only; regeneration returns a draft that must be saved explicitly |
| Structured outputs | zod schemas, validated parsing, corrective retry, raw output stored |
| Evidence traceability | Findings store response ids; the analyzer rejects unknown refs; reports cite finding ids; the report appendix quotes the source responses |
| Repeatability | Experiments lock after their first run; every run stores its frozen config, model and prompt versions; run-to-run comparison flags unstable findings and sentiment shifts |
| Bias and diversity | Similarity checks on generated and saved personas; repetitive-answer detection; single-participant findings are labelled |
| Limitations | Sample size, failures, flags, number of runs, warnings and a disclaimer on every report; `missing_information` becomes "unanswered question" findings |
| Confidence | Shown as "self-reported by the model", never as a probability |

## Security

- Supabase Auth with cookie sessions; `proxy.ts` gates pages and API routes; every handler re-checks the session.
- RLS plus composite ownership foreign keys; the service-role key is used only by the worker, which always scopes by `owner_id`.
- zod validation and length limits on every input; React escaping (no `dangerouslySetInnerHTML`).
- Limits: participants, questions, personas per project and generation, concurrent runs, plus a per-user AI rate limit.
- Errors are logged by type and message only (no prompts or responses); clients get generic messages.
- Usability tests: authorized sites only, network guard on every request, an isolated context per persona,
  constrained actions, human approval for risky clicks, step, time and concurrency limits, and a worker process
  separate from the web app.
