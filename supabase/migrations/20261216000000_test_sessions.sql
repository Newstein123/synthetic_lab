-- Saved test login sessions for usability tests behind a login (including social login).
-- A human signs in once with a dedicated test account; only the resulting cookies and
-- local storage for the project's allowed domains are kept, encrypted with a server key.

create table public.test_sessions (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id        uuid not null unique,
  status            text not null default 'recording_requested'
                      check (status in ('recording_requested', 'recording', 'save_requested', 'active', 'failed', 'cancelled')),
  source            text not null check (source in ('recorded', 'uploaded')),
  encrypted_state   text,                       -- AES-256-GCM; never readable by users (see grants below)
  cookie_count      int not null default 0,
  domains           text[] not null default '{}',
  expires_at        timestamptz,
  recorded_at       timestamptz,
  claimed_by        text,
  heartbeat_at      timestamptz,
  error             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create trigger test_sessions_updated_at before update on public.test_sessions
  for each row execute function public.set_updated_at();

alter table public.test_sessions enable row level security;
create policy test_sessions_owner_all on public.test_sessions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Users may see and manage session metadata, but never read or write the encrypted state;
-- only the server (service role) handles it.
revoke all on public.test_sessions from anon, authenticated;
grant select (id, owner_id, project_id, status, source, cookie_count, domains, expires_at, recorded_at, error, created_at, updated_at)
  on public.test_sessions to authenticated;
grant insert (project_id, status, source) on public.test_sessions to authenticated;
grant update (status, error) on public.test_sessions to authenticated;
grant delete on public.test_sessions to authenticated;

-- Experiments opt in to starting logged in.
alter table public.research_experiments add column use_test_session boolean not null default false;

-- Claims a login recording request for a worker that can show a browser window.
create or replace function public.claim_login_recording(worker_id text)
returns setof public.test_sessions
language sql security definer set search_path = '' as $$
  update public.test_sessions s
     set status = 'recording', claimed_by = worker_id, heartbeat_at = now(), error = null
   where s.id = (
     select id from public.test_sessions
      where status = 'recording_requested'
      order by created_at
      for update skip locked
      limit 1)
  returning s.*;
$$;
revoke all on function public.claim_login_recording(text) from public, anon, authenticated;
grant execute on function public.claim_login_recording(text) to service_role;
