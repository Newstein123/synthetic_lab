-- Browser workers report in every minute, so the app can show whether usability
-- tests will start and monitoring can tell a stopped worker from an idle one.
create table public.worker_heartbeats (
  worker_id       text primary key check (char_length(worker_id) <= 200),
  version         text not null default '' check (char_length(version) <= 100),
  started_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  busy            boolean not null default false,
  login_recording boolean not null default false
);
create index worker_heartbeats_last_seen_idx on public.worker_heartbeats(last_seen_at);

alter table public.worker_heartbeats enable row level security;
-- Any signed-in user may see whether a worker is online (no user data here); only workers write.
create policy worker_heartbeats_select on public.worker_heartbeats for select to authenticated using (true);
