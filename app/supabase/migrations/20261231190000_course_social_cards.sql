create table public.course_social_cards (
 course_id integer primary key references public.cursos(id) on delete cascade,
 settings jsonb not null,
 photo text check (length(photo)<=3000000),
 revision uuid not null default gen_random_uuid()
);
alter table public.course_social_cards enable row level security;
revoke all on public.course_social_cards from public, anon, authenticated;
grant select,insert,update,delete on public.course_social_cards to service_role;
