-- Agenda compartida para todos los servicios de mentoría.
-- `fecha_fin` conserva el final real de la sesión; `fecha_bloqueo_fin` añade
-- el descanso del servicio para impedir que otro servicio ocupe ese margen.
alter table public.mentoria_reservas
  add column if not exists fecha_bloqueo_fin timestamptz;

update public.mentoria_reservas as reserva
set fecha_bloqueo_fin = reserva.fecha_fin + make_interval(mins => servicio.descanso_minutos)
from public.mentoria_servicios as servicio
where servicio.id = reserva.servicio_id
  and reserva.fecha_bloqueo_fin is null;

alter table public.mentoria_reservas
  drop constraint if exists mentorias_reservas_sin_solape;

alter table public.mentoria_reservas
  add constraint mentorias_reservas_sin_solape
  exclude using gist (
    tstzrange(fecha_inicio, coalesce(fecha_bloqueo_fin, fecha_fin), '[)') with &&
  ) where (estado in ('pendiente_pago', 'confirmada', 'realizada'));

create index if not exists mentoria_reservas_agenda_idx
  on public.mentoria_reservas(fecha_inicio, fecha_bloqueo_fin)
  where estado in ('pendiente_pago', 'confirmada', 'realizada');
