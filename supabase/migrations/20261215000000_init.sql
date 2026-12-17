-- SyntheticLab schema (PostgreSQL / Supabase).
--
-- Ownership model: every row carries owner_id (defaulting to auth.uid()).
-- Child tables reference their parent with a composite (parent_id, owner_id)
-- foreign key, so a row can never point at another user's data even though
-- foreign-key checks bypass RLS. RLS then limits every table to its owner.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ── Users (profile mirror of auth.users) ──────────────────────────────
create table public.users (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  display_name text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, display_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Projects ─────────────────────────────────────────────────────────
create table public.projects (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                text not null check (char_length(name) between 1 and 120),
  description         text not null default '' check (char_length(description) <= 4000),
  industry            text not null default '' check (char_length(industry) <= 200),
  target_market       text not null default '' check (char_length(target_market) <= 200),
  target_audience     text not null default '' check (char_length(target_audience) <= 1000),
  problem_statement   text not null default '' check (char_length(problem_statement) <= 4000),
  product_stage       text not null default 'idea'
                        check (product_stage in ('idea', 'prototype', 'mvp', 'launched', 'scaling')),
  research_objectives text[] not null default '{}',
  status              text not null default 'active' check (status in ('active', 'archived')),
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, owner_id)
);
create index projects_owner_idx on public.projects(owner_id, created_at desc);

-- ── Synthetic users & frozen snapshots ───────────────────────────────
create table public.synthetic_users (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id          uuid not null,
  name                text not null check (char_length(name) between 1 and 120),
  occupation          text not null default '' check (char_length(occupation) <= 200),
  age_range           text check (char_length(age_range) <= 40),
  experience_level    text not null check (experience_level in ('novice', 'intermediate', 'expert')),
  technical_knowledge text not null check (technical_knowledge in ('low', 'medium', 'high')),
  budget_sensitivity  text not null check (budget_sensitivity in ('low', 'medium', 'high')),
  background          text not null default '' check (char_length(background) <= 4000),
  goals               text[] not null default '{}',
  motivations         text[] not null default '{}',
  pain_points         text[] not null default '{}',
  preferences         text[] not null default '{}',
  decision_factors    text[] not null default '{}',
  behavioral_traits   text[] not null default '{}',
  source              text not null check (source in ('ai', 'manual', 'demo')),
  version             int not null default 1 check (version >= 1),
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create index synthetic_users_project_idx on public.synthetic_users(project_id, created_at);
create index synthetic_users_owner_idx on public.synthetic_users(owner_id);

-- Immutable copy of a profile version. Simulations reference a snapshot,
-- so later edits never change what a past run was based on.
create table public.persona_snapshots (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  synthetic_user_id uuid,
  version           int not null,
  profile           jsonb not null,
  created_at        timestamptz not null default now(),
  unique (id, owner_id),
  unique (synthetic_user_id, version),
  foreign key (synthetic_user_id, owner_id) references public.synthetic_users(id, owner_id)
    on delete set null (synthetic_user_id)
);
create index persona_snapshots_owner_idx on public.persona_snapshots(owner_id);

-- ── Experiments ──────────────────────────────────────────────────────
create table public.research_experiments (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id          uuid not null,
  name                text not null check (char_length(name) between 1 and 160),
  type                text not null check (type in ('problem_discovery', 'concept_evaluation', 'feature_preference', 'pricing_exploration', 'messaging_positioning')),
  objective           text not null default '' check (char_length(objective) <= 2000),
  hypothesis          text not null default '' check (char_length(hypothesis) <= 2000),
  additional_context  text not null default '' check (char_length(additional_context) <= 6000),
  evaluation_criteria text[] not null default '{}',
  status              text not null default 'draft' check (status in ('draft', 'archived')),
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create index research_experiments_project_idx on public.research_experiments(project_id, created_at desc);
create index research_experiments_owner_idx on public.research_experiments(owner_id, created_at desc);

create table public.experiment_questions (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  experiment_id uuid not null,
  position      int not null,
  text          text not null check (char_length(text) between 1 and 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (experiment_id, owner_id) references public.research_experiments(id, owner_id) on delete cascade
);
create index experiment_questions_experiment_idx on public.experiment_questions(experiment_id, position);

create table public.experiment_participants (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  experiment_id     uuid not null,
  synthetic_user_id uuid not null,
  created_at        timestamptz not null default now(),
  unique (experiment_id, synthetic_user_id),
  foreign key (experiment_id, owner_id) references public.research_experiments(id, owner_id) on delete cascade,
  foreign key (synthetic_user_id, owner_id) references public.synthetic_users(id, owner_id) on delete cascade
);
create index experiment_participants_user_idx on public.experiment_participants(synthetic_user_id);

-- ── Simulation runs & raw responses ──────────────────────────────────
create table public.simulation_runs (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id        uuid not null,
  experiment_id     uuid not null,
  run_number        int not null,
  status            text not null default 'queued'
                      check (status in ('queued', 'running', 'analyzing', 'completed', 'failed', 'cancelled')),
  cancel_requested  boolean not null default false,
  progress_done     int not null default 0,
  progress_failed   int not null default 0,
  progress_total    int not null default 0,
  provider          text not null check (provider in ('gemini', 'mock', 'demo')),
  model             text not null,
  prompt_versions   jsonb not null default '{}',
  experiment_config jsonb not null, -- frozen experiment fields, questions and participant snapshot ids
  analysis_status   text not null default 'pending' check (analysis_status in ('pending', 'running', 'done', 'failed')),
  analysis_error    text,
  heartbeat_at      timestamptz,
  started_at        timestamptz,
  finished_at       timestamptz,
  error             text,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, owner_id),
  unique (experiment_id, run_number),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade,
  foreign key (experiment_id, owner_id) references public.research_experiments(id, owner_id) on delete cascade
);
create index simulation_runs_owner_idx on public.simulation_runs(owner_id, created_at desc);
create index simulation_runs_project_idx on public.simulation_runs(project_id, created_at desc);
create index simulation_runs_active_idx on public.simulation_runs(owner_id, status)
  where status in ('queued', 'running', 'analyzing');

create table public.simulation_responses (
  id                       uuid primary key default gen_random_uuid(),
  owner_id                 uuid not null default auth.uid() references auth.users(id) on delete cascade,
  run_id                   uuid not null,
  synthetic_user_id        uuid,
  persona_snapshot_id      uuid not null,
  question_id              uuid,
  question_position        int not null,
  status                   text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed')),
  attempts                 int not null default 0,
  claimed_at               timestamptz,
  response                 text,
  reasoning                text,
  relevant_traits          text[] not null default '{}',
  concerns                 text[] not null default '{}',
  sentiment                text check (sentiment in ('positive', 'neutral', 'negative', 'mixed')),
  self_reported_confidence text check (self_reported_confidence in ('low', 'medium', 'high')),
  missing_information      text,
  flags                    jsonb not null default '[]', -- [{code, message}] from the response validator
  raw_output               jsonb,                       -- model output exactly as received (before validation)
  error                    text,
  model                    text,
  prompt_version           text,
  duration_ms              int,
  completed_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (id, owner_id),
  unique (run_id, persona_snapshot_id, question_position),
  foreign key (run_id, owner_id) references public.simulation_runs(id, owner_id) on delete cascade,
  foreign key (persona_snapshot_id, owner_id) references public.persona_snapshots(id, owner_id) on delete restrict,
  foreign key (synthetic_user_id, owner_id) references public.synthetic_users(id, owner_id)
    on delete set null (synthetic_user_id),
  foreign key (question_id, owner_id) references public.experiment_questions(id, owner_id)
    on delete set null (question_id)
);
create index simulation_responses_run_idx on public.simulation_responses(run_id, status);
create index simulation_responses_snapshot_idx on public.simulation_responses(persona_snapshot_id);
create index simulation_responses_user_idx on public.simulation_responses(synthetic_user_id);
create index simulation_responses_question_idx on public.simulation_responses(question_id);

-- ── Analysis ─────────────────────────────────────────────────────────
create table public.research_findings (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null default auth.uid() references auth.users(id) on delete cascade,
  run_id                uuid not null,
  project_id            uuid not null,
  type                  text not null check (type in ('theme', 'need', 'pain_point', 'preference', 'pricing', 'objection', 'opportunity', 'contradiction', 'gap', 'data_quality')),
  title                 text not null,
  observation           text not null, -- what synthetic users said (paraphrased, with evidence ids)
  interpretation        text,          -- what it may indicate (AI interpretation)
  recommendation        text,          -- what to investigate or do next
  importance            text not null default 'medium' check (importance in ('high', 'medium', 'low')),
  evidence_response_ids uuid[] not null default '{}',
  persona_snapshot_ids  uuid[] not null default '{}',
  source                text not null check (source in ('ai', 'rule', 'demo')),
  model                 text,
  prompt_version        text,
  position              int not null default 0,
  created_at            timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (run_id, owner_id) references public.simulation_runs(id, owner_id) on delete cascade,
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create index research_findings_run_idx on public.research_findings(run_id, position);
create index research_findings_project_idx on public.research_findings(project_id);

create table public.research_reports (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  run_id         uuid not null unique,
  project_id     uuid not null,
  title          text not null,
  sections       jsonb not null, -- validated by the report zod schema
  limitations    jsonb not null, -- sample size, simulation count, warnings
  generated_by   text not null check (generated_by in ('ai', 'mock', 'demo')),
  model          text,
  prompt_version text,
  version        int not null default 1,
  is_demo        boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (run_id, owner_id) references public.simulation_runs(id, owner_id) on delete cascade,
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade
);
create index research_reports_project_idx on public.research_reports(project_id, created_at desc);
create index research_reports_owner_idx on public.research_reports(owner_id, created_at desc);

-- ── Decision Center ──────────────────────────────────────────────────
create table public.decision_actions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id  uuid not null,
  finding_id  uuid,
  title       text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  next_step   text not null default '' check (char_length(next_step) <= 1000),
  priority    text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status      text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (project_id, owner_id) references public.projects(id, owner_id) on delete cascade,
  foreign key (finding_id, owner_id) references public.research_findings(id, owner_id)
    on delete set null (finding_id)
);
create index decision_actions_project_idx on public.decision_actions(project_id, created_at desc);
create index decision_actions_owner_idx on public.decision_actions(owner_id, status);
create index decision_actions_finding_idx on public.decision_actions(finding_id);

-- ── updated_at triggers ──────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['users', 'projects', 'synthetic_users', 'research_experiments', 'experiment_questions',
    'simulation_runs', 'simulation_responses', 'research_reports', 'decision_actions']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end $$;

-- ── Row Level Security ───────────────────────────────────────────────
alter table public.users enable row level security;
create policy users_self_select on public.users for select to authenticated using (id = (select auth.uid()));
create policy users_self_update on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['projects', 'synthetic_users', 'persona_snapshots', 'research_experiments',
    'experiment_questions', 'experiment_participants', 'simulation_runs', 'simulation_responses',
    'research_findings', 'research_reports', 'decision_actions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',
      t || '_owner_all', t);
  end loop;
end $$;

-- Snapshots are immutable once written.
create policy persona_snapshots_no_update on public.persona_snapshots as restrictive for update to authenticated using (false);
