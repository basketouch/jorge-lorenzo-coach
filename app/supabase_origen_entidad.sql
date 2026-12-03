-- Origen de cada alumno: de qué entidad (federación, asociación, club) viene.
--
-- Una fila por alumno y entidad. La rellena el webhook de Stripe cuando alguien compra desde la página de su
-- entidad (/entidades/[slug]), o el panel de admin a mano. Sirve para filtrar alumnos por entidad y exportar
-- su informe de visionado.
--
--   entidad          slug de la entidad (el de src/data/entidades.ts, por ejemplo 'aaeeb')
--   origen           'compra' (llegó por la página de la entidad) o 'manual' (asignado desde el panel)
--   aviso_pago_en    cuándo se le mostró en el pago el aviso de que la entidad puede recibir su informe de
--                    visionado. Solo lo rellena el webhook; las asignaciones manuales quedan sin fecha.
--   stripe_session_id  sesión de pago de la que viene (null en las manuales)
--
-- Idempotente. Aplícala UNA VEZ en el SQL Editor de Supabase antes de desplegar el código que la usa
-- (si no está aplicada, las compras siguen funcionando: el webhook solo anota un error en el log).
--
-- Sin políticas RLS a propósito: solo el rol de servicio (la web, desde el servidor) puede leer y escribir.
-- Así un alumno no puede asignarse ni quitarse una entidad desde su navegador.

create table if not exists public.usuario_entidad (
  user_id           uuid not null references auth.users(id) on delete cascade,
  entidad           text not null,
  origen            text not null default 'manual' check (origen in ('compra', 'manual')),
  aviso_pago_en     timestamptz,
  stripe_session_id text,
  created_at        timestamptz not null default now(),
  primary key (user_id, entidad)
);

create index if not exists usuario_entidad_entidad_idx on public.usuario_entidad (entidad);

alter table public.usuario_entidad enable row level security;

-- Deshacer (solo si hiciera falta):
-- drop table if exists public.usuario_entidad;
