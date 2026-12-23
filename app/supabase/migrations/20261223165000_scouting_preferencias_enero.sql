create table public.scouting_disponibilidad (
 user_id uuid primary key references auth.users(id) on delete cascade,
 horas smallint[] not null check (cardinality(horas)=3 and array_ndims(horas)=1 and array_lower(horas,1)=1 and array_position(horas,null) is null and 0 <= all(horas) and 7 >= all(horas)),
 updated_at timestamptz not null default now()
);
comment on column public.scouting_disponibilidad.horas is 'Máscara por sesión. Bits 1, 2 y 4 para las tres franjas. Cero indica sin preferencia.';
create table public.scouting_horario (
 curso_id integer primary key references public.cursos(id) check (curso_id=6),
 horas smallint[] not null check (cardinality(horas)=3 and array_ndims(horas)=1 and array_lower(horas,1)=1 and array_position(horas,null) is null and horas[1] between 18 and 20 and horas[2] between 19 and 21 and horas[3] between 18 and 20),
 confirmed_at timestamptz not null default now()
);
create table public.scouting_avisos (
 user_id uuid primary key references auth.users(id) on delete cascade,
 sent_at timestamptz not null default now()
);
alter table public.scouting_disponibilidad enable row level security;
alter table public.scouting_horario enable row level security;
alter table public.scouting_avisos enable row level security;
revoke all on public.scouting_disponibilidad, public.scouting_horario, public.scouting_avisos from public, anon, authenticated;
grant select,insert,update on public.scouting_disponibilidad to service_role;
grant select,insert on public.scouting_horario,public.scouting_avisos to service_role;