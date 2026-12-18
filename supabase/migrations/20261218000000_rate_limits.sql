-- Shared rate limiter. Counts live in Postgres so the limit holds across every app instance
-- (serverless functions each have their own memory).

create table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null
);
-- One row per user and bucket. No policies: only hit_rate_limit (security definer) reads or writes it.
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one call in the signed-in user's fixed window for `bucket` and returns whether it is allowed.
-- The key always includes auth.uid(), so a user can only spend their own budget.
create or replace function public.hit_rate_limit(bucket text, max_hits integer, window_seconds integer)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  rl public.rate_limits;
begin
  if uid is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  insert into public.rate_limits as r (key, window_start, hits)
  values (bucket || ':' || uid::text, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start <= now() - make_interval(secs => window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start <= now() - make_interval(secs => window_seconds) then now() else r.window_start end
  returning r.* into rl;
  return query select
    rl.hits <= max_hits,
    greatest(1, ceil(extract(epoch from rl.window_start + make_interval(secs => window_seconds) - now()))::integer);
end;
$$;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.hit_rate_limit(text, integer, integer) to authenticated;
