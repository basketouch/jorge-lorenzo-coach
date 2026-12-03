-- Pago de mentorías mediante Stripe. Aplicada en producción el 3 de diciembre de 2026.
alter table public.mentoria_servicios
  add column if not exists precio_cents integer,
  add column if not exists stripe_price_id text;

alter table public.mentoria_servicios
  drop constraint if exists mentoria_servicios_pago_check;
alter table public.mentoria_servicios
  add constraint mentoria_servicios_pago_check
  check ((precio_cents is null and stripe_price_id is null) or (precio_cents is not null and precio_cents > 0 and stripe_price_id is not null));

alter table public.mentoria_reservas
  add column if not exists stripe_checkout_session_id text unique,
  add column if not exists pago_expira_en timestamptz;

alter table public.mentoria_reservas
  drop constraint if exists mentoria_reservas_estado_check;
alter table public.mentoria_reservas
  add constraint mentoria_reservas_estado_check
  check (estado in ('pendiente_pago', 'confirmada', 'cancelada', 'realizada', 'no_asistio'));

alter table public.mentoria_reservas
  drop constraint if exists mentorias_reservas_sin_solape;
alter table public.mentoria_reservas
  add constraint mentorias_reservas_sin_solape
  exclude using gist (tstzrange(fecha_inicio, fecha_fin, '[)') with &&)
  where (estado in ('pendiente_pago', 'confirmada', 'realizada'));

create index if not exists mentoria_reservas_pago_expira_idx on public.mentoria_reservas(pago_expira_en) where estado = 'pendiente_pago';
