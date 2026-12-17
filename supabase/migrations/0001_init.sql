-- SyntheticLab schema (PostgreSQL / Supabase).
-- Mirrors src/lib/db/types.ts. The app's server uses the service-role key;
-- RLS is enabled so nothing is readable with the anon key.

create extension if not exists pgcrypto;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ── Accounts ──────────────────────────────────────────────────────────
create table users (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  name        text not null,
  created_at  timestamptz not null default now()
);

-- ── Projects & authorized websites ───────────────────────────────────
create table projects (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  status      text not null default 'active' check (status in ('active', 'archived')),
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index projects_owner_idx on projects(owner_id, created_at desc);

create table applications (
  id                      uuid primary key default gen_random_uuid(),
  project_id              uuid not null references projects(id) on delete cascade,
  name                    text not null,
  base_url                text not null check (base_url ~ '^https?://'),
  allowed_domains         text[] not null check (cardinality(allowed_domains) between 1 and 10),
  authorization_confirmed boolean not null default false,
  authorized_by           text not null default '',
  test_account_notes      text not null default '',
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index applications_project_idx on applications(project_id);

-- ── Synthetic users ──────────────────────────────────────────────────
create table synthetic_users (
  id                    uuid primary key default gen_random_uuid(),
  project_id            uuid references projects(id) on delete cascade, -- null = shared library
  name                  text not null,
  archetype             text not null,
  avatar_color          text not null default '#7c3aed',
  background            text not null default '',
  experience_level      text not null check (experience_level in ('novice', 'intermediate', 'expert')),
  technical_knowledge   text not null check (technical_knowledge in ('low', 'medium', 'high')),
  patience              text not null default 'medium' check (patience in ('low', 'medium', 'high')),
  goals                 text[] not null default '{}',
  motivations           text[] not null default '{}',
  preferences           text[] not null default '{}',
  behavioral_traits     text[] not null default '{}',
  testing_objectives    text[] not null default '{}',
  behavior_instructions text not null default '',
  source                text not null check (source in ('ai_generated', 'manual', 'duplicated', 'demo')),
  is_demo               boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index synthetic_users_project_idx on synthetic_users(project_id);

-- ── Scenarios & tasks ────────────────────────────────────────────────
create table test_scenarios (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references projects(id) on delete cascade,
  application_id     uuid references applications(id) on delete set null,
  name               text not null,
  objective          text not null default '',
  max_steps_per_task int not null default 15 check (max_steps_per_task between 3 and 40),
  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index test_scenarios_project_idx on test_scenarios(project_id);

create table scenario_synthetic_users (
  id                uuid primary key default gen_random_uuid(),
  scenario_id       uuid not null references test_scenarios(id) on delete cascade,
  synthetic_user_id uuid not null references synthetic_users(id) on delete cascade,
  created_at        timestamptz not null default now(),
  unique (scenario_id, synthetic_user_id)
);

create table test_tasks (
  id               uuid primary key default gen_random_uuid(),
  scenario_id      uuid not null references test_scenarios(id) on delete cascade,
  position         int not null,
  title            text not null,
  instructions     text not null default '',
  success_criteria text not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index test_tasks_scenario_idx on test_tasks(scenario_id, position);

-- ── Runs & browser evidence ──────────────────────────────────────────
create table test_runs (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id) on delete cascade,
  scenario_id     uuid not null references test_scenarios(id) on delete cascade,
  status          text not null check (status in ('queued', 'running', 'awaiting_approval', 'analyzing', 'completed', 'failed', 'stopped')),
  mode            text not null check (mode in ('live', 'demo')),
  is_demo         boolean not null default false,
  model           text,
  started_at      timestamptz,
  finished_at     timestamptz,
  error           text,
  metrics         jsonb,
  report          jsonb,
  analysis_status text not null default 'pending' check (analysis_status in ('pending', 'running', 'done', 'failed')),
  created_at      timestamptz not null default now()
);
create index test_runs_project_idx on test_runs(project_id, created_at desc);
create index test_runs_scenario_idx on test_runs(scenario_id, created_at desc);
create index test_runs_active_idx on test_runs(status) where status in ('queued', 'running', 'awaiting_approval', 'analyzing');

create table browser_sessions (
  id                 uuid primary key default gen_random_uuid(),
  run_id             uuid not null references test_runs(id) on delete cascade,
  synthetic_user_id  uuid not null references synthetic_users(id) on delete cascade,
  status             text not null check (status in ('pending', 'running', 'awaiting_approval', 'completed', 'failed', 'stopped')),
  current_task_id    uuid references test_tasks(id) on delete set null,
  current_step       int not null default 0,
  task_results       jsonb not null default '[]',
  pending_approval   jsonb,
  last_screenshot_id uuid,
  started_at         timestamptz,
  finished_at        timestamptz,
  error              text,
  created_at         timestamptz not null default now()
);
create index browser_sessions_run_idx on browser_sessions(run_id);

create table screenshots (
  id           uuid primary key default gen_random_uuid(),
  run_id       uuid not null references test_runs(id) on delete cascade,
  session_id   uuid not null references browser_sessions(id) on delete cascade,
  task_id      uuid references test_tasks(id) on delete set null,
  step_index   int not null,
  storage_path text not null, -- relative to the screenshot store (local dir or storage bucket)
  page_url     text not null,
  page_title   text not null default '',
  width        int not null,
  height       int not null,
  created_at   timestamptz not null default now()
);
create index screenshots_run_idx on screenshots(run_id, created_at);
create index screenshots_session_idx on screenshots(session_id);

create table browser_actions (
  id                 uuid primary key default gen_random_uuid(),
  run_id             uuid not null references test_runs(id) on delete cascade,
  session_id         uuid not null references browser_sessions(id) on delete cascade,
  task_id            uuid not null references test_tasks(id) on delete cascade,
  step_index         int not null,
  action_type        text not null check (action_type in ('navigate', 'click', 'fill', 'select', 'scroll', 'wait', 'screenshot', 'finish')),
  target_element_id  text,
  target_description text,
  value              text, -- passwords are masked before storage
  url_before         text,
  url_after          text,
  ai_reasoning       text,
  ai_confusion       text,
  outcome            text not null check (outcome in ('success', 'error', 'rejected', 'blocked', 'denied', 'awaiting_approval')),
  error              text,
  duration_ms        int not null default 0,
  screenshot_id      uuid references screenshots(id) on delete set null,
  created_at         timestamptz not null default now()
);
create index browser_actions_run_idx on browser_actions(run_id, created_at);
create index browser_actions_session_task_idx on browser_actions(session_id, task_id, step_index);

-- ── Analysis ─────────────────────────────────────────────────────────
create table findings (
  id                uuid primary key default gen_random_uuid(),
  run_id            uuid not null references test_runs(id) on delete cascade,
  project_id        uuid not null references projects(id) on delete cascade,
  title             text not null,
  severity          text not null check (severity in ('critical', 'high', 'medium', 'low')),
  category          text not null check (category in ('task_failure', 'repeated_actions', 'navigation', 'confusing_element', 'error_handling', 'content', 'other')),
  description       text not null default '',
  evidence          jsonb not null, -- { observed, observed_source, action_ids[], screenshot_ids[], synthetic_user_ids[], task_ids[] }
  ai_interpretation text,           -- null when produced only by deterministic rules
  source            text not null check (source in ('rule', 'ai', 'demo')),
  created_at        timestamptz not null default now()
);
create index findings_run_idx on findings(run_id);
create index findings_project_severity_idx on findings(project_id, severity);

create table recommendations (
  id          uuid primary key default gen_random_uuid(),
  finding_id  uuid not null references findings(id) on delete cascade,
  run_id      uuid not null references test_runs(id) on delete cascade,
  title       text not null,
  description text not null default '',
  effort      text not null check (effort in ('low', 'medium', 'high')),
  source      text not null check (source in ('rule', 'ai', 'demo')),
  created_at  timestamptz not null default now()
);
create index recommendations_finding_idx on recommendations(finding_id);
create index recommendations_run_idx on recommendations(run_id);

-- ── Triggers & RLS ───────────────────────────────────────────────────
create trigger projects_updated before update on projects for each row execute function set_updated_at();
create trigger applications_updated before update on applications for each row execute function set_updated_at();
create trigger synthetic_users_updated before update on synthetic_users for each row execute function set_updated_at();
create trigger test_scenarios_updated before update on test_scenarios for each row execute function set_updated_at();
create trigger test_tasks_updated before update on test_tasks for each row execute function set_updated_at();

do $$
declare t text;
begin
  foreach t in array array['users','projects','applications','synthetic_users','test_scenarios','scenario_synthetic_users',
    'test_tasks','test_runs','browser_sessions','screenshots','browser_actions','findings','recommendations']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
