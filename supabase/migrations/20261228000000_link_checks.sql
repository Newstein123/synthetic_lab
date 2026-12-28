-- Link checks: the worker crawls the project's authorized website (optionally with a saved test
-- login) and reports broken links, missing images/scripts and long redirect chains.
-- No AI is involved; the same network guard as usability tests applies.

create table public.link_checks (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id        uuid not null,
  check_number      int not null,
  status            text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  -- Where the crawl starts; on one of the project's allowed domains (checked by the app and the worker).
  start_url         text not null check (char_length(start_url) <= 2048),
  -- Crawl with this saved login (cookies) so signed-in pages are checked too.
  session_id        uuid,
  login_label       text,
  max_pages         int not null default 200 check (max_pages between 1 and 500),
  cancel_requested  boolean not null default false,
  claimed_by        text,
  heartbeat_at      timestamptz,
  started_at        timestamptz,
  finished_at       timestamptz,
  pages_checked     int not null default 0,
  links_checked     int not null default 0,
  broken_count      int not null default 0,
  -- done | page_limit | time_limit | bot_wall | cancelled
  stop_reason       text,
  error             text,
  -- { broken: [...], unverified: [...], redirects: [...], skipped: [...] } (see lib/browser/link-utils)
  results           jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (project_id, check_number),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade,
  foreign key (session_id, project_id) references public.test_sessions(id, project_id) on delete set null (session_id)
);
create index link_checks_project_idx on public.link_checks(project_id, check_number desc);
create index link_checks_active_idx on public.link_checks(status, created_at) where status in ('queued', 'running');

alter table public.link_checks enable row level security;
create policy link_checks_owner_all on public.link_checks for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger link_checks_updated_at before update on public.link_checks
  for each row execute function public.set_updated_at();
-- Users start checks and ask to cancel them; status, progress and results are written by the worker only.
revoke insert, update on public.link_checks from authenticated;
grant insert (project_id, check_number, start_url, session_id, login_label, max_pages) on public.link_checks to authenticated;
grant update (cancel_requested) on public.link_checks to authenticated;

-- Workers only: the oldest queued check, or one whose worker stopped sending heartbeats.
create or replace function public.claim_link_check(worker_id text, stale_after interval default interval '2 minutes')
returns setof public.link_checks
language sql security definer set search_path = '' as $$
  update public.link_checks c
     set status = 'running', claimed_by = worker_id, heartbeat_at = now(), started_at = coalesce(c.started_at, now())
   where c.id = (
     select id from public.link_checks
      where status = 'queued' or (status = 'running' and (heartbeat_at is null or heartbeat_at < now() - stale_after))
      order by created_at
      for update skip locked
      limit 1)
  returning c.*;
$$;
revoke all on function public.claim_link_check(text, interval) from public, anon, authenticated;
grant execute on function public.claim_link_check(text, interval) to service_role;
