create table public.course_openings (
 slug text primary key references public.cursos(slug) on update cascade,
 priority_at timestamptz not null, general_at timestamptz not null,
 phase text not null default 'waiting' check(phase in ('waiting','priority','general')),
 checked_at timestamptz, ready boolean not null default false,
 report text not null default 'Pendiente de apertura', notified_at timestamptz,
 retry_at timestamptz, locked_until timestamptz, owner_id uuid not null,
 check(general_at>=priority_at+interval '30 minutes')
);
create table public.course_invitations (
 token uuid primary key default gen_random_uuid(),slug text not null references public.course_openings(slug) on delete cascade,
 delivery_id uuid unique not null, email text not null, created_at timestamptz not null default now()
);
alter table public.course_openings enable row level security;
alter table public.course_invitations enable row level security;
revoke all on public.course_openings,public.course_invitations from anon,authenticated,public;
grant all on public.course_openings,public.course_invitations to service_role;
