-- AI usage per account: one row per model call, written by the server and the worker
-- (service role). Costs are estimates from the configured per-token prices.

create table public.ai_usage (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users(id) on delete cascade,
  project_id     uuid references public.projects(id) on delete set null,
  run_id         uuid references public.simulation_runs(id) on delete set null,
  purpose        text not null check (char_length(purpose) <= 80),
  model          text not null check (char_length(model) <= 80),
  input_tokens   int not null default 0 check (input_tokens >= 0),
  output_tokens  int not null default 0 check (output_tokens >= 0),
  cost_usd       numeric(12, 6) not null default 0 check (cost_usd >= 0),
  created_at     timestamptz not null default now()
);
create index ai_usage_owner_created_idx on public.ai_usage(owner_id, created_at);
create index ai_usage_run_idx on public.ai_usage(run_id);
create index ai_usage_project_idx on public.ai_usage(project_id);

alter table public.ai_usage enable row level security;
-- Owners can read their usage; only the server and worker (service role) write it.
create policy ai_usage_owner_select on public.ai_usage for select to authenticated
  using (owner_id = (select auth.uid()));

-- Totals for the signed-in user, optionally since a time and/or for one run. Runs with the
-- caller's rights, so row-level security limits it to their own usage.
create or replace function public.ai_usage_summary(since timestamptz default null, for_run uuid default null)
returns table (calls bigint, input_tokens bigint, output_tokens bigint, cost_usd numeric)
language sql stable security invoker set search_path = '' as $$
  select count(*), coalesce(sum(u.input_tokens), 0), coalesce(sum(u.output_tokens), 0), coalesce(sum(u.cost_usd), 0)
    from public.ai_usage u
   where u.owner_id = (select auth.uid())
     and (since is null or u.created_at >= since)
     and (for_run is null or u.run_id = for_run);
$$;
revoke all on function public.ai_usage_summary(timestamptz, uuid) from public, anon;
grant execute on function public.ai_usage_summary(timestamptz, uuid) to authenticated;
