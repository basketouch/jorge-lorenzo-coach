create table if not exists public.mentoria_agenda_disponibilidad (
  id uuid primary key default gen_random_uuid(),
  dia_semana smallint not null check (dia_semana between 1 and 7),
  hora_inicio time not null,
  hora_fin time not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mentoria_agenda_disponibilidad_horas_validas check (hora_fin > hora_inicio),
  constraint mentoria_agenda_disponibilidad_unica unique (dia_semana, hora_inicio, hora_fin)
);

alter table public.mentoria_agenda_disponibilidad enable row level security;

create index if not exists mentoria_agenda_disponibilidad_dia_idx
  on public.mentoria_agenda_disponibilidad (dia_semana, activo);

insert into public.mentoria_agenda_disponibilidad (dia_semana, hora_inicio, hora_fin, activo)
select dia_semana, hora_inicio, hora_fin, activo
from public.mentoria_disponibilidad
where servicio_id = 'b19fea58-c56c-4356-893d-bd3250095ab3'
on conflict (dia_semana, hora_inicio, hora_fin) do update
set activo = excluded.activo, updated_at = now();
