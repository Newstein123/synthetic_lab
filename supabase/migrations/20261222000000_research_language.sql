-- Language that personas answer in and that analysis and reports are written in.
alter table public.projects
  add column research_language text not null default 'en' check (research_language in ('en', 'ja'));
