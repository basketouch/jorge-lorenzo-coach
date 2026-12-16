-- Certificados de formación completada.
--
-- Un certificado por alumno y curso. Se emite desde la web cuando el registro de visionado
-- (tabla `progreso`) confirma que ha visto todos los vídeos. Las horas de la sesión de cierre
-- se suman solo si Jorge ha marcado la reserva como «realizada».
--
-- La tabla se consulta solo desde rutas del servidor (cliente admin): sin políticas, nadie la lee
-- desde el navegador. La verificación pública (/certificado/<código>) la hace el servidor.

create table if not exists public.certificados (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  user_id uuid not null references auth.users(id) on delete cascade,
  curso_id integer not null references public.cursos(id) on delete restrict,
  nombre text not null check (char_length(nombre) between 2 and 120),
  minutos_video integer not null check (minutos_video > 0),
  minutos_sesion integer not null default 0 check (minutos_sesion >= 0),
  umbral_visionado smallint not null default 90,
  emitido_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  revocado boolean not null default false,
  unique (user_id, curso_id)
);

alter table public.certificados enable row level security;
