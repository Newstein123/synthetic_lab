# Deploying SyntheticLab

Three pieces run in production:

| Piece | Where | Notes |
| --- | --- | --- |
| Database, auth, file storage | Supabase (hosted) | All data is protected by row-level security |
| Web app (Next.js) | Vercel, or any Node host with `next start` | Runs interview simulations in the background with `after()` |
| Browser worker | Any always-on container host | Runs usability tests in headless Chromium (`Dockerfile.worker`) |

Before every deploy, run `npm run typecheck && npm run lint && npm test && npm run build`. Also run
`npm run test:integration` and `npm run test:e2e` against the local stack.

## 1. Supabase

1. Create a project in the region closest to your users, then apply the migrations:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push          # applies supabase/migrations/* (tables, RLS, storage buckets, functions)
   ```
2. **Authentication → URL configuration**
   - Site URL: `https://<your-domain>`
   - Redirect URLs: `https://<your-domain>/auth/callback` (add preview domains if you use them)
3. **Authentication → Providers → Email:** keep **Confirm email** on.
4. **Authentication → SMTP:** add a real email provider (Resend, Postmark, SES, SendGrid…). Supabase's
   built-in sender allows only a few emails per hour, so sign-ups would fail. The default email templates
   work as they are.
5. **Project settings → API:** copy the URL, the anon key and the service-role key.
6. Turn on backups (point-in-time recovery on the Pro plan) before real users arrive.

`supabase/config.jsonc` only configures the local stack. Hosted settings live in the dashboard.

## 2. Secrets

Generate new production values. Don't reuse the ones in `.env.local`.

| Variable | Web app | Worker | How to get it |
| --- | :-: | :-: | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | Supabase API settings |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✓ | | Supabase API settings (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✓ | ✓ | Supabase API settings. **Secret**: bypasses RLS |
| `GEMINI_API_KEY` | ✓ | ✓ | Google AI Studio or Vertex. Use a paid-tier key and set a budget alert |
| `GEMINI_MODEL` | optional | optional | Default `gemini-2.5-flash` |
| `SYNTHETICLAB_SESSION_KEY` | ✓ | ✓ | `openssl rand -base64 32`. **Same value on both**. It encrypts saved test logins |

**Never set these in production.** Each one is for local development or tests only:

- `AI_PROVIDER`
- `SYNTHETICLAB_ALLOW_LOCAL_TARGETS`
- `WORKER_HEADED`
- `SYNTHETICLAB_LOGIN_RECORDING`

With `NODE_ENV=production`, login recording is off. Users save a test login by uploading a Playwright
session file instead, and the app hides the **Record test login** button.

The limits in `.env.example` (`SYNTHETICLAB_MAX_*`, timeouts) are optional and have safe defaults.

## 3. Web app on Vercel

1. Import the repository and keep the framework preset as Next.js. Add the web-app variables above for
   **Production** (and Preview, if previews should work).
2. Put the functions in the same region as the Supabase project (**Settings → Functions → Region**).
3. Simulations run in `after()` with `maxDuration = 300` seconds, the Hobby plan's limit.
   - A run that outlives its function is not lost. Every answer is saved as it finishes. The run page
     restarts a run whose heartbeat is more than 60 s old, and it continues with the remaining questions.
4. Rate limits (20 AI calls per minute per user, 10 run starts per minute per user) are counted in Postgres,
   so they hold across all instances.
5. Deploy, then open `https://<your-domain>/login`.

On another Node host: run `npm ci && npm run build && npm start` behind HTTPS. Allow a 30 s drain on
shutdown so pending `after()` work can finish.

## 4. Browser worker

```bash
docker build -f Dockerfile.worker -t syntheticlab-worker .
docker run --env-file worker.env -p 8080:8080 syntheticlab-worker
```

- Host it where containers stay running, for example Fly.io, Railway, Render (background worker), Cloud Run
  with minimum instances set to 1, or ECS. It polls the database, so **scale-to-zero won't work**.
- Allocate 2 GB of memory per worker (Chromium, with 2 participants at a time by default).
- Health check: `GET :8080/health`.
- For more throughput, run more replicas. Jobs are claimed with `FOR UPDATE SKIP LOCKED`, and if a worker
  stalls, another one picks up its run after 2 minutes.
- **Network:** allow internet egress only, with no route to your private network or cloud metadata.
  The built-in URL guard already blocks those addresses. This is defence in depth.

- **Fixed outgoing IP (optional):** so site owners can allowlist the tester, route the worker's traffic through
  a NAT with a reserved address. On Cloud Run: a subnet in the worker's region, a Cloud Router and Cloud NAT
  with a static IP, then `gcloud run services update syntheticlab-worker --network=… --subnet=… --vpc-egress=all-traffic`.
  Put the address in `SYNTHETICLAB_EGRESS_IPS` on the web app so the website card shows it.
- **Monitoring:** the worker records a heartbeat every minute (Settings shows *Browser worker: Online*) and logs
  `[worker] alive` every 5 minutes. In Cloud Monitoring, a log-based metric on that line with a
  "metric absent for 15 minutes" alert catches a stopped worker, and a log-match alert on worker errors catches
  failing runs.

Without a worker, interview research still works. Usability runs stay queued.

## 5. Smoke test after deploying

1. Sign up with a real address, confirm the email and sign in.
2. **Settings:** Gemini shows as connected.
3. Create a project, generate 3 personas, run a Problem Discovery experiment and open its report.
4. Create a decision from a report action and check that it appears in the Decision Center.
5. Set the project's test website to `https://www.saucedemo.com/` (allowed domain `saucedemo.com`) and run a
   usability test with the task "Log in with username standard_user and password secret_sauce".
   Live tiles should appear, and the report should show screenshots.
6. In a private window, open a report URL from step 3. You should be sent to `/login`.
7. Check the response headers on any page: `content-security-policy`, `x-frame-options: DENY` and
   `strict-transport-security`.

## Known gaps before a public launch

These don't block a pilot with invited users. Fix them before opening sign-ups to everyone.

- **Error monitoring for the web app:** worker alerts exist (see above); web-app errors go to Vercel's logs only.
  Add Sentry or similar.
- **Legal review:** the terms and privacy pages are plain-language drafts that describe how the product works.
  Have a lawyer review them, add the operating company's details and governing law, and set
  `SYNTHETICLAB_CONTACT_EMAIL`.
- **Billing:** monthly usage limits exist per account, but there are no paid plans yet.
