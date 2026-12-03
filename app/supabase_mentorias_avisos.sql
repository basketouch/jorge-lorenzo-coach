-- Seguimiento de los avisos transaccionales de cada reserva. Las tablas ya tienen RLS
-- y estas columnas solo se escriben desde rutas del servidor con la clave de servicio.
alter table public.mentoria_reservas
  add column if not exists confirmacion_enviada_at timestamptz,
  add column if not exists recordatorio_24h_enviado_at timestamptz,
  add column if not exists recordatorio_1h_enviado_at timestamptz;

create index if not exists mentoria_reservas_recordatorio_24h_idx
  on public.mentoria_reservas (fecha_inicio)
  where estado = 'confirmada' and recordatorio_24h_enviado_at is null;

create index if not exists mentoria_reservas_recordatorio_1h_idx
  on public.mentoria_reservas (fecha_inicio)
  where estado = 'confirmada' and recordatorio_1h_enviado_at is null;
