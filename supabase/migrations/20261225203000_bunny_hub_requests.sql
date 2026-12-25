create table public.bunny_hub_requests (
 id uuid primary key default gen_random_uuid(),
 video_id uuid not null,
 growth_id uuid,
 email_id uuid,
 language text not null default 'es' check(language in ('es','en')),
 target_url text,
 created_at timestamptz not null default now(),
 checked_at timestamptz,
 state text not null default 'pending' check(state in ('pending','linked','review')),
 check (growth_id is not null or email_id is not null),
 check (target_url is null or (email_id is not null and target_url like 'https://%'))
);
alter table public.bunny_hub_requests enable row level security;
revoke all on public.bunny_hub_requests from public, anon, authenticated;
grant select,insert,update on public.bunny_hub_requests to service_role;
create index bunny_hub_queue on public.bunny_hub_requests(checked_at nulls first,created_at) where state='pending';
create index bunny_hub_history on public.bunny_hub_requests(video_id,created_at desc);
