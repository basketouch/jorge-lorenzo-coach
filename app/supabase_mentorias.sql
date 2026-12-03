-- Agenda propia de mentorías. Las tablas se consumen solo desde rutas del servidor.
create extension if not exists btree_gist;

create table if not exists public.mentoria_servicios (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  titulo text not null check (char_length(titulo) between 3 and 120),
  descripcion text,
  duracion_minutos integer not null check (duracion_minutos between 15 and 240),
  descanso_minutos integer not null default 15 check (descanso_minutos between 0 and 120),
  acceso text not null default 'publico' check (acceso in ('publico', 'alumnos')),
  curso_id integer references public.cursos(id) on delete set null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (acceso = 'publico' or curso_id is not null)
);

create table if not exists public.mentoria_disponibilidad (
  id uuid primary key default gen_random_uuid(),
  servicio_id uuid not null references public.mentoria_servicios(id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 1 and 7),
  hora_inicio time not null,
  hora_fin time not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  check (hora_fin > hora_inicio),
  unique (servicio_id, dia_semana, hora_inicio, hora_fin)
);

create table if not exists public.mentoria_bloqueos (
  id uuid primary key default gen_random_uuid(),
  inicio timestamptz not null,
  fin timestamptz not null,
  motivo text,
  created_at timestamptz not null default now(),
  check (fin > inicio)
);

create table if not exists public.mentoria_reservas (
  id uuid primary key default gen_random_uuid(),
  servicio_id uuid not null references public.mentoria_servicios(id) on delete restrict,
  usuario_id uuid references auth.users(id) on delete set null,
  nombre text not null check (char_length(nombre) between 2 and 100),
  email text not null check (email = lower(trim(email))),
  fecha_inicio timestamptz not null,
  fecha_fin timestamptz not null,
  estado text not null default 'confirmada' check (estado in ('confirmada', 'cancelada', 'realizada', 'no_asistio')),
  mensaje text,
  nota_interna text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fecha_fin > fecha_inicio)
);

alter table public.mentoria_reservas
  add constraint mentorias_reservas_sin_solape
  exclude using gist (tstzrange(fecha_inicio, fecha_fin, '[)') with &&)
  where (estado in ('confirmada', 'realizada'));

create index if not exists mentoria_disponibilidad_servicio_idx on public.mentoria_disponibilidad(servicio_id, dia_semana);
create index if not exists mentoria_reservas_servicio_fecha_idx on public.mentoria_reservas(servicio_id, fecha_inicio);
create index if not exists mentoria_reservas_email_idx on public.mentoria_reservas(email, fecha_inicio desc);
create index if not exists mentoria_bloqueos_fechas_idx on public.mentoria_bloqueos(inicio, fin);

alter table public.mentoria_servicios enable row level security;
alter table public.mentoria_disponibilidad enable row level security;
alter table public.mentoria_bloqueos enable row level security;
alter table public.mentoria_reservas enable row level security;
