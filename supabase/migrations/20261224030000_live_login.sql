-- Signing in to the tested site from inside SyntheticLab. The worker's browser runs hidden;
-- it publishes its latest screen here and replays the user's clicks and keystrokes.

alter table public.test_sessions
  add column live_frame   text,          -- latest screenshot, base64 JPEG, while recording
  add column live_url     text,
  add column frame_seq    int not null default 0;
grant select (live_frame, live_url, frame_seq) on public.test_sessions to authenticated;

-- Inputs waiting for the worker. Typed text is encrypted by the server before it is stored,
-- users can add inputs but never read them back, and the worker deletes each one once applied.
create table public.test_session_inputs (
  id          bigint generated always as identity primary key,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id  uuid not null references public.test_sessions(id) on delete cascade,
  kind        text not null check (kind in ('click', 'type', 'key', 'scroll', 'back')),
  x           int check (x between 0 and 1280),
  y           int check (y between 0 and 800),
  dy          int check (dy between -2000 and 2000),
  key         text check (key in ('Enter', 'Tab', 'Backspace', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Space')),
  payload     text check (char_length(payload) <= 2000),   -- encrypted text for "type"
  created_at  timestamptz not null default now()
);
create index test_session_inputs_session_idx on public.test_session_inputs(session_id, id);

alter table public.test_session_inputs enable row level security;
create policy test_session_inputs_owner_insert on public.test_session_inputs for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.test_sessions s where s.id = session_id and s.owner_id = (select auth.uid()) and s.status = 'recording')
  );
revoke all on public.test_session_inputs from anon, authenticated;
grant insert (session_id, kind, x, y, dy, key, payload) on public.test_session_inputs to authenticated;
