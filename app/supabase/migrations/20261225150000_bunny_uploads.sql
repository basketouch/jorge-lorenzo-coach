create table public.bunny_uploads (
  video_id uuid primary key,
  library_id text not null check (library_id ~ '^[0-9]+$'),
  title text not null check (length(title) between 1 and 150),
  purpose text not null check (purpose in ('lesson','library','scouting-example')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  published_at timestamptz,
  check (published_at is null or (purpose='scouting-example' and ready_at is not null))
);
create index bunny_uploads_purpose_created on public.bunny_uploads(purpose,created_at desc);
alter table public.bunny_uploads enable row level security;
revoke all on public.bunny_uploads from public,anon,authenticated;
grant select,insert,update on public.bunny_uploads to service_role;
