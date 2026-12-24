create table public.analysis_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  path text not null,
  anonymous_id uuid not null,
  event_name text not null check (event_name in ('page_viewed','video_progress','course_program')),
  source text, campaign text, content text,
  video_id uuid not null, playback_id uuid,
  seconds integer check (seconds between 0 and 86400),
  percent smallint check (percent between 0 and 100)
);
alter table public.analysis_events enable row level security;
revoke all on public.analysis_events from anon, authenticated, public;
grant insert, select on public.analysis_events to service_role;
create index analysis_events_page_date on public.analysis_events(path,created_at);
comment on table public.analysis_events is 'Video progress is cumulative. Use max(seconds) and max(percent) per playback_id.';
