-- Usability testing: synthetic participants use a real, authorized website in an
-- isolated browser run by the browser worker (npm run worker).

-- ── Authorized test website per project ──────────────────────────────
alter table public.projects
  add column test_url text check (test_url is null or test_url ~ '^https?://'),
  add column test_allowed_domains text[] not null default '{}' check (cardinality(test_allowed_domains) <= 10),
  add column test_authorized_at timestamptz,
  add column test_authorization_note text not null default '' check (char_length(test_authorization_note) <= 500);

-- ── Usability experiments: tasks with success criteria ───────────────
alter table public.research_experiments drop constraint research_experiments_type_check;
alter table public.research_experiments add constraint research_experiments_type_check
  check (type in ('problem_discovery', 'concept_evaluation', 'feature_preference', 'pricing_exploration', 'messaging_positioning', 'usability_test'));
alter table public.research_experiments
  add column max_steps_per_task int not null default 12 check (max_steps_per_task between 3 and 25);

alter table public.experiment_questions
  add column success_criteria text check (success_criteria is null or char_length(success_criteria) <= 500);

-- ── Runs executed by the browser worker ──────────────────────────────
alter table public.simulation_runs
  add column runner text not null default 'server' check (runner in ('server', 'browser')),
  add column claimed_by text;

-- One response row = one persona's attempt at one task.
alter table public.simulation_responses
  add column task_outcome text check (task_outcome in ('completed', 'failed', 'gave_up', 'step_limit', 'cancelled')),
  add column steps_taken int not null default 0,
  add column live_screenshot_path text,
  add column pending_approval jsonb,            -- { step_id, description, requested_at }
  add column approval_decision text check (approval_decision in ('approved', 'denied'));

create table public.browser_steps (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references auth.users(id) on delete cascade,
  run_id             uuid not null,
  response_id        uuid not null,
  step_index         int not null,
  action_type        text not null check (action_type in ('navigate', 'click', 'fill', 'select', 'scroll', 'wait', 'finish', 'error')),
  target_description text,
  value              text,                      -- typed passwords are masked before storage
  url_before         text,
  url_after          text,
  outcome            text not null check (outcome in ('success', 'error', 'rejected', 'blocked', 'denied', 'awaiting_approval')),
  error              text,
  ai_thought         text,
  ai_confusion       text,
  screenshot_path    text,                      -- object in the browser-shots bucket
  duration_ms        int not null default 0,
  created_at         timestamptz not null default now(),
  foreign key (run_id, owner_id) references public.simulation_runs(id, owner_id) on delete cascade,
  foreign key (response_id, owner_id) references public.simulation_responses(id, owner_id) on delete cascade
);
create index browser_steps_response_idx on public.browser_steps(response_id, step_index);
create index browser_steps_run_idx on public.browser_steps(run_id, created_at);

alter table public.browser_steps enable row level security;
-- Owners can read their steps; only the worker (service role) writes them.
create policy browser_steps_owner_select on public.browser_steps for select to authenticated
  using (owner_id = (select auth.uid()));

-- ── Screenshot storage ───────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('browser-shots', 'browser-shots', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy browser_shots_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'browser-shots' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Job claiming for the browser worker ──────────────────────────────
-- Claims the oldest queued browser run, or one whose worker stopped sending heartbeats.
create or replace function public.claim_browser_run(worker_id text, stale_after interval default interval '2 minutes')
returns setof public.simulation_runs
language sql security definer set search_path = '' as $$
  update public.simulation_runs r
     set claimed_by = worker_id, heartbeat_at = now(), status = case when r.status = 'queued' then 'running' else r.status end,
         started_at = coalesce(r.started_at, now())
   where r.id = (
     select id from public.simulation_runs
      where runner = 'browser'
        and (status = 'queued' or (status in ('running', 'analyzing') and (heartbeat_at is null or heartbeat_at < now() - stale_after)))
      order by created_at
      for update skip locked
      limit 1)
  returning r.*;
$$;
revoke all on function public.claim_browser_run(text, interval) from public, anon, authenticated;
grant execute on function public.claim_browser_run(text, interval) to service_role;
