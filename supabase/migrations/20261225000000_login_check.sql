-- "Check login": the worker opens the test website with the saved login (and once without it),
-- compares the two, and keeps a screenshot of what a tester would see, so a login that does not
-- carry over is caught before a run is spent on it.

alter table public.test_sessions
  add column check_status        text check (check_status in ('requested', 'running', 'signed_in', 'signed_out', 'unclear', 'failed')),
  add column check_requested_at  timestamptz,
  add column checked_at          timestamptz,
  add column check_url           text,
  add column check_note          text check (char_length(check_note) <= 500),
  add column check_frame         text;   -- screenshot with the saved login, base64 JPEG
grant select (check_status, check_requested_at, checked_at, check_url, check_note, check_frame) on public.test_sessions to authenticated;

-- Claims the oldest requested check of an active login.
create or replace function public.claim_login_check(worker_id text)
returns setof public.test_sessions
language sql security definer set search_path = '' as $$
  update public.test_sessions s
     set check_status = 'running', claimed_by = worker_id
   where s.id = (
     select id from public.test_sessions
      where check_status = 'requested' and status = 'active'
      order by check_requested_at
      for update skip locked
      limit 1)
  returning s.*;
$$;
revoke all on function public.claim_login_check(text) from public, anon, authenticated;
grant execute on function public.claim_login_check(text) to service_role;
