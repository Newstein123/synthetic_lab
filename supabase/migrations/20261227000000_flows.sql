-- Flows: usability tests run one after another as one journey across roles, for example
-- a recruiter publishes and invites, a candidate takes the assessment, the recruiter reviews it.
-- Each step is an existing usability test with its own login and report; a flow run adds a
-- summary across the steps.

alter table public.research_experiments add constraint research_experiments_id_project_key unique (id, project_id);

create table public.flows (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id       uuid not null,
  name             text not null check (char_length(btrim(name)) between 1 and 160),
  -- Stop when a step's tasks were not all completed, so later steps don't run against nothing.
  stop_on_failure  boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, owner_id),
  unique (id, project_id),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create index flows_project_idx on public.flows(project_id, created_at desc);

create table public.flow_steps (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  flow_id        uuid not null,
  project_id     uuid not null,
  position       int not null check (position between 0 and 9),
  experiment_id  uuid not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (flow_id, position),
  -- Steps are usability tests of the flow's own project.
  foreign key (flow_id, project_id) references public.flows(id, project_id) on delete cascade,
  foreign key (experiment_id, project_id) references public.research_experiments(id, project_id) on delete cascade
);
create index flow_steps_experiment_idx on public.flow_steps(experiment_id);

create table public.flow_runs (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  flow_id           uuid not null,
  project_id        uuid not null,
  run_number        int not null,
  status            text not null default 'running' check (status in ('running', 'finished', 'stopped', 'cancelled')),
  -- The step whose test run is (or was last) active.
  current_position  int not null default 0,
  -- Frozen at start: [{ position, experiment_id, name, login_label }].
  steps             jsonb not null,
  stop_on_failure   boolean not null,
  error             text,
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, owner_id),
  unique (flow_id, run_number),
  foreign key (flow_id, owner_id) references public.flows(id, owner_id) on delete cascade
);
create index flow_runs_active_idx on public.flow_runs(status) where status = 'running';

-- A flow's later steps are created up front, "waiting" until the step before them finishes.
-- Workers only claim "queued" runs, so waiting runs stay put.
alter table public.simulation_runs drop constraint simulation_runs_status_check;
alter table public.simulation_runs add constraint simulation_runs_status_check
  check (status in ('waiting', 'queued', 'running', 'analyzing', 'completed', 'failed', 'cancelled'));
alter table public.simulation_runs
  add column flow_run_id uuid,
  add column flow_position int,
  add constraint simulation_runs_flow_run_fkey foreign key (flow_run_id, owner_id)
    references public.flow_runs(id, owner_id) on delete set null (flow_run_id);
create index simulation_runs_flow_run_idx on public.simulation_runs(flow_run_id, flow_position) where flow_run_id is not null;

do $$
declare t text;
begin
  foreach t in array array['flows', 'flow_steps', 'flow_runs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',
      t || '_owner_all', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
