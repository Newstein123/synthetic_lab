-- Testing a site the owner controls: bot-protection handling and unattended runs.

-- A task attempt stopped by the site's bot protection (Cloudflare, CAPTCHA…) is
-- not a usability failure; it gets its own outcome.
alter table public.simulation_responses drop constraint simulation_responses_task_outcome_check;
alter table public.simulation_responses add constraint simulation_responses_task_outcome_check
  check (task_outcome in ('completed', 'failed', 'gave_up', 'step_limit', 'cancelled', 'blocked'));

alter table public.projects
  -- Sent as the X-SyntheticLab-Access header on requests to the project's own domains,
  -- so the owner can let the tester through their bot protection.
  add column test_access_token text check (test_access_token is null or test_access_token ~ '^[A-Za-z0-9_-]{24,64}$'),
  -- The owner pre-approves clicks that would otherwise wait for a reviewer (checkout,
  -- delete…) on their own test site. Payment details are still never entered.
  add column test_auto_approve boolean not null default false;
