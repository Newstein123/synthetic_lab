-- Experiment stimuli: screenshots or mockups shown to synthetic participants.
-- Files live in the private "stimuli" bucket under "<owner_id>/<experiment_id>/<file>".

create table public.experiment_stimuli (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  experiment_id uuid not null,
  position      int not null default 0,
  caption       text not null check (char_length(caption) between 1 and 300),
  storage_path  text not null unique,
  mime_type     text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes    int not null check (size_bytes between 1 and 5242880),
  created_at    timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (experiment_id, owner_id) references public.research_experiments(id, owner_id) on delete cascade,
  -- The object must sit in the owner's folder for this experiment.
  check (storage_path like owner_id::text || '/' || experiment_id::text || '/%')
);
create index experiment_stimuli_experiment_idx on public.experiment_stimuli(experiment_id, position);

alter table public.experiment_stimuli enable row level security;
create policy experiment_stimuli_owner_all on public.experiment_stimuli for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Private bucket, images only, 5 MB per file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stimuli', 'stimuli', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Users can only touch objects in their own top-level folder.
create policy stimuli_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'stimuli' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy stimuli_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'stimuli' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy stimuli_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'stimuli' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Responses can record which screens a participant referred to.
alter table public.simulation_responses add column stimulus_refs text[] not null default '{}';
