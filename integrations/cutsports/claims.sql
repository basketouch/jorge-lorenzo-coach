create table public.scouting_cutsports_claims(
 student uuid primary key,
 email text not null unique,
 discount_id text,
 transaction_id text,
 subscription_id text unique,
 claimed_at timestamptz,
 locked_until timestamptz,
 lock_id uuid,
 created_at timestamptz not null default now()
);
alter table public.scouting_cutsports_claims enable row level security;
revoke all on public.scouting_cutsports_claims from public,anon,authenticated;
grant select,insert,update on public.scouting_cutsports_claims to service_role;
