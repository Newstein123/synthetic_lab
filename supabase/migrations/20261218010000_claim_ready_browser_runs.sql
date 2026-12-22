-- A run row is inserted before its responses (one statement for all of them), so a worker polling in
-- between claimed an empty run and failed it. Only claim runs whose responses exist.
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
        and exists (select 1 from public.simulation_responses s where s.run_id = simulation_runs.id)
      order by created_at
      for update skip locked
      limit 1)
  returning r.*;
$$;
revoke all on function public.claim_browser_run(text, interval) from public, anon, authenticated;
grant execute on function public.claim_browser_run(text, interval) to service_role;
