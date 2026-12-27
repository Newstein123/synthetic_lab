-- Several saved test logins per project, one per role (e.g. "Recruiter", "Candidate", "Admin").
-- Each usability test picks which login its testers start with.

alter table public.test_sessions
  add column label text not null default 'Default' check (char_length(btrim(label)) between 1 and 40);
alter table public.test_sessions drop constraint test_sessions_project_id_key;
create unique index test_sessions_project_label_key on public.test_sessions (project_id, lower(btrim(label)));
-- Lets experiments reference a login of their own project (see the foreign key below).
alter table public.test_sessions add constraint test_sessions_id_project_key unique (id, project_id);

grant select (label) on public.test_sessions to authenticated;
grant insert (label) on public.test_sessions to authenticated;

-- The login a usability test starts with. Deleting the login clears it, and the test then
-- asks for another one instead of silently running signed out.
alter table public.research_experiments
  add column test_session_id uuid,
  add constraint research_experiments_test_session_fkey
    foreign key (test_session_id, project_id) references public.test_sessions(id, project_id)
    on delete set null (test_session_id);
create index research_experiments_test_session_idx on public.research_experiments(test_session_id);

-- Existing logged-in tests keep using their project's (until now only) login.
update public.research_experiments e
   set test_session_id = s.id
  from public.test_sessions s
 where s.project_id = e.project_id and e.use_test_session;
