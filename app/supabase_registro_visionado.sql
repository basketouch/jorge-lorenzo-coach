-- Registro de visionado de las lecciones en vídeo.
--
-- Amplía la tabla `progreso` (ver supabase_cursos.sql) con:
--   1. completada_en        → cuándo marcó el alumno la lección como completada.
--   2. Visionado real       → porcentaje máximo visto, tiempo de reproducción acumulado y duración del vídeo,
--                             medidos con el reproductor de Bunny Stream (player.js).
--
-- Es idempotente: se puede ejecutar más de una vez sin efectos secundarios.
-- Aplícala UNA VEZ en el SQL Editor de Supabase (proyecto «Jorge Lorenzo Coach») ANTES de publicar el código
-- de la web que la usa. El código antiguo sigue funcionando con la migración aplicada.
--
-- Importante sobre qué es este registro: son datos que informa el navegador del alumno mientras reproduce el
-- vídeo. Sirven como control de visionado, pero no son una prueba infalible y la web no emite certificados
-- ni acredita horas. Ver «Límites» al final del archivo.

-- ─── 1. Columnas nuevas ───────────────────────────────────────────────────────────────────────────────

alter table public.progreso add column if not exists completada_en    timestamptz;
alter table public.progreso add column if not exists porcentaje_max   smallint    not null default 0;
alter table public.progreso add column if not exists segundos_vistos  integer     not null default 0;
alter table public.progreso add column if not exists duracion_s       integer;
alter table public.progreso add column if not exists primera_vista_en timestamptz;
alter table public.progreso add column if not exists ultima_vista_en  timestamptz;

-- Rangos válidos (se añaden solo si no existen, para poder repetir la migración).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'progreso_porcentaje_max_rango') then
    alter table public.progreso
      add constraint progreso_porcentaje_max_rango check (porcentaje_max between 0 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'progreso_segundos_vistos_positivo') then
    alter table public.progreso
      add constraint progreso_segundos_vistos_positivo check (segundos_vistos >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'progreso_duracion_s_positiva') then
    alter table public.progreso
      add constraint progreso_duracion_s_positiva check (duracion_s is null or duracion_s > 0);
  end if;
end $$;

-- ─── 2. Fecha de «completada» (la pone el servidor, no el navegador) ───────────────────────────────

create or replace function public.progreso_fecha_completada()
returns trigger
language plpgsql
as $$
begin
  if new.completada is true then
    if tg_op = 'INSERT' or old.completada is distinct from true then
      new.completada_en := now();          -- se acaba de marcar
    else
      new.completada_en := old.completada_en;  -- ya estaba marcada: no se toca la fecha
    end if;
  else
    new.completada_en := null;             -- desmarcada: se limpia la fecha
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists progreso_fecha_completada on public.progreso;
create trigger progreso_fecha_completada
  before insert or update on public.progreso
  for each row execute function public.progreso_fecha_completada();

-- Las lecciones que ya estaban completadas antes de esta migración se quedan con completada_en = null:
-- no se conoce la fecha real y no se inventa. El informe las muestra como «sin fecha».

-- ─── 3. Función de registro de visionado ───────────────────────────────────────────────────────────
-- El navegador llama a esta función cada 15-30 s mientras se reproduce y al pausar/terminar.
-- Hace una única escritura por llamada, nunca retrocede valores y limita lo que puede sumarse de una vez.
--
--   p_leccion_id   lección que se está viendo
--   p_porcentaje   porcentaje máximo alcanzado en esta sesión (0-100)
--   p_segundos     segundos de reproducción nuevos desde el último guardado
--   p_duracion_s   duración del vídeo según el reproductor, en segundos

create or replace function public.registrar_visionado(
  p_leccion_id integer,
  p_porcentaje integer,
  p_segundos   integer,
  p_duracion_s integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_pct  integer := least(100, greatest(0, coalesce(p_porcentaje, 0)));
  -- Un guardado cubre, como mucho, un par de minutos de reproducción (el navegador guarda cada 15-30 s;
  -- el margen cubre pestañas en segundo plano y vídeos a 2x).
  v_delta integer := least(120, greatest(0, coalesce(p_segundos, 0)));
  v_dur   integer := case when p_duracion_s > 0 then least(p_duracion_s, 86400) end;
begin
  if v_user is null then
    raise exception 'No autenticado';
  end if;

  insert into public.progreso as p (
    user_id, leccion_id, completada, porcentaje_max, segundos_vistos, duracion_s,
    primera_vista_en, ultima_vista_en
  )
  values (v_user, p_leccion_id, false, v_pct, v_delta, v_dur, now(), now())
  on conflict (user_id, leccion_id) do update set
    porcentaje_max   = greatest(p.porcentaje_max, excluded.porcentaje_max),
    segundos_vistos  = p.segundos_vistos + excluded.segundos_vistos,
    duracion_s       = coalesce(excluded.duracion_s, p.duracion_s),
    primera_vista_en = coalesce(p.primera_vista_en, excluded.primera_vista_en),
    ultima_vista_en  = excluded.ultima_vista_en;
end;
$$;

revoke all on function public.registrar_visionado(integer, integer, integer, integer) from public, anon;
grant execute on function public.registrar_visionado(integer, integer, integer, integer) to authenticated;

-- ─── 4. Permisos: el alumno solo escribe lo suyo, y las métricas solo por la función ─────────────────
-- Las políticas RLS de supabase_cursos.sql ya limitan cada fila a su propietario (auth.uid() = user_id).
-- Además, se quitan los permisos de escritura directa sobre las columnas de visionado: el alumno solo puede
-- tocar directamente «completada» (como hasta ahora). El visionado se escribe únicamente con la función de
-- arriba, que valida y limita los valores. El rol de servicio (panel de admin, webhook) no se ve afectado.

revoke insert, update on public.progreso from authenticated;
grant insert (user_id, leccion_id, completada) on public.progreso to authenticated;
grant update (completada)                       on public.progreso to authenticated;

-- ─── 5. Índice para el informe del panel de administración ─────────────────────────────────────────
create index if not exists progreso_user_idx on public.progreso (user_id);

-- ─── Límites (para tenerlos presentes al enseñar este registro a terceros) ──────────────────────────
-- · Lo informa el navegador del alumno: un alumno técnico podría llamar a la función a mano. Los topes
--   (120 s por llamada) y la exigencia de sesión iniciada dificultan, pero no impiden, el falseo.
-- · Un vídeo visto fuera de la web (por ejemplo, abriendo el enlace de Bunny directamente) no se registra.
-- · No se mide la atención del alumno, solo que el vídeo se reproducía.
-- · Si el alumno cierra la pestaña de golpe, se pierde como mucho lo reproducido desde el último guardado.
--
-- ─── Deshacer (solo si hiciera falta) ─────────────────────────────────────────────────────────────────
-- drop trigger if exists progreso_fecha_completada on public.progreso;
-- drop function if exists public.progreso_fecha_completada();
-- drop function if exists public.registrar_visionado(integer, integer, integer, integer);
-- grant insert, update on public.progreso to authenticated;
-- alter table public.progreso
--   drop column if exists completada_en, drop column if exists porcentaje_max,
--   drop column if exists segundos_vistos, drop column if exists duracion_s,
--   drop column if exists primera_vista_en, drop column if exists ultima_vista_en;
