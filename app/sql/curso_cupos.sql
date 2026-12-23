-- Run in a test database first. Additive only; does not activate the course or link the legacy Stripe field.
create table public.curso_cupos (
  curso_id integer primary key references public.cursos(id) on delete restrict,
  habilitado boolean not null default false,
  aforo integer not null check (aforo > 0),
  preventa_plazas integer not null check (preventa_plazas > 0 and preventa_plazas < aforo),
  preventa_precio integer not null check (preventa_precio > 0),
  ordinario_precio integer not null check (ordinario_precio > preventa_precio),
  preventa_stripe text not null,
  ordinario_stripe text not null check (ordinario_stripe <> preventa_stripe)
);
create table public.curso_cupo_reservas (
  id uuid primary key,
  curso_id integer not null references public.curso_cupos(curso_id) on delete restrict,
  email_hash text not null check (length(email_hash)=64),
  tramo text not null check (tramo in ('preventa','ordinario')),
  precio integer not null check (precio > 0),
  stripe_price_id text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','pagada','expirada')),
  stripe_session_id text unique,
  creado_en timestamptz not null default now(),
  expira_en timestamptz not null,
  confirmado_en timestamptz,
  atribucion jsonb not null default '{}'::jsonb
);
create index curso_cupo_reservas_estado on public.curso_cupo_reservas(curso_id, estado, tramo, expira_en);
create unique index curso_cupo_email_activo on public.curso_cupo_reservas(curso_id,email_hash) where estado in ('pendiente','pagada');
alter table public.curso_cupos enable row level security;
alter table public.curso_cupo_reservas enable row level security;
revoke all on public.curso_cupos,public.curso_cupo_reservas from public, anon, authenticated;
grant select,insert,update on public.curso_cupos,public.curso_cupo_reservas to service_role;
-- Conservative quote: pending bookings count until Stripe confirms expiry; no fallback to ordinary until 10 early payments.
create or replace function public.curso_cupo_estado(p_slug text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare c record; pagadas integer; pendientes integer; early_paid integer; early_pending integer;
begin
  select cfg.*, cur.activo, cur.en_venta, cur.fecha_apertura, cur.fecha_cierre into c
  from public.curso_cupos cfg join public.cursos cur on cur.id=cfg.curso_id where cur.slug=p_slug;
  if not found then return jsonb_build_object('estado','cerrado'); end if;
  select count(*) filter(where estado='pagada'), count(*) filter(where estado='pendiente'),
         count(*) filter(where estado='pagada' and tramo='preventa'), count(*) filter(where estado='pendiente' and tramo='preventa')
    into pagadas,pendientes,early_paid,early_pending from public.curso_cupo_reservas where curso_id=c.curso_id;
  if not c.habilitado or c.activo is not true or not (coalesce(c.en_venta,false) or coalesce(c.fecha_apertura<=now(),false)) or coalesce(c.fecha_cierre<=now(),false) then
    return jsonb_build_object('estado','cerrado','pagadas',pagadas,'pendientes',pendientes,'aforo',c.aforo);
  end if;
  if pagadas>=c.aforo then return jsonb_build_object('estado','agotado','pagadas',pagadas,'pendientes',pendientes,'aforo',c.aforo); end if;
  if pagadas+pendientes>=c.aforo or (early_paid<c.preventa_plazas and early_paid+early_pending>=c.preventa_plazas) then
    return jsonb_build_object('estado','espera','pagadas',pagadas,'pendientes',pendientes,'aforo',c.aforo);
  end if;
  return jsonb_build_object('estado','disponible','pagadas',pagadas,'pendientes',pendientes,'aforo',c.aforo,
    'tramo',case when early_paid<c.preventa_plazas then 'preventa' else 'ordinario' end,
    'precio',case when early_paid<c.preventa_plazas then c.preventa_precio else c.ordinario_precio end);
end $$;

create or replace function public.curso_cupo_reservar(p_slug text,p_id uuid,p_email_hash text,p_precio integer,p_atribucion jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare c record; q jsonb; r public.curso_cupo_reservas%rowtype;
begin
  -- Same row-level lock serializes all allocations for this course.
  select cfg.* into c from public.curso_cupos cfg join public.cursos cur on cur.id=cfg.curso_id
    where cur.slug=p_slug for update of cfg,cur;
  if not found then return jsonb_build_object('estado','cerrado'); end if;
  q:=public.curso_cupo_estado(p_slug);
  if q->>'estado'='cerrado' then return q; end if;
  select * into r from public.curso_cupo_reservas where id=p_id;
  if found then
    if r.curso_id<>c.curso_id or r.email_hash<>p_email_hash or r.precio<>p_precio then return jsonb_build_object('estado','conflicto'); end if;
    if r.estado='pendiente' then return jsonb_build_object('estado','reservada','reserva',to_jsonb(r)); end if;
    return jsonb_build_object('estado',r.estado);
  end if;
  select * into r from public.curso_cupo_reservas where curso_id=c.curso_id and email_hash=p_email_hash and estado in ('pendiente','pagada');
  if found then return jsonb_build_object('estado',case when r.estado='pagada' then 'pagada' else 'duplicada' end); end if;
  if q->>'estado'<>'disponible' then return q; end if;
  if (q->>'precio')::integer is distinct from p_precio then return jsonb_build_object('estado','precio_cambiado','precio',(q->>'precio')::integer); end if;
  insert into public.curso_cupo_reservas(id,curso_id,email_hash,tramo,precio,stripe_price_id,expira_en,atribucion)
    values(p_id,c.curso_id,p_email_hash,q->>'tramo',p_precio,
      case when q->>'tramo'='preventa' then c.preventa_stripe else c.ordinario_stripe end,
      date_trunc('second',now()+interval '35 minutes'),coalesce(p_atribucion,'{}'::jsonb)) returning * into r;
  return jsonb_build_object('estado','reservada','reserva',to_jsonb(r));
end $$;

-- Session binding / terminal state. Only called by the server after a trusted Stripe response.
create or replace function public.curso_cupo_confirmar(p_id uuid,p_session text,p_estado text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare r public.curso_cupo_reservas%rowtype;
begin
  if p_estado not in ('pendiente','pagada','expirada') or p_session is null or p_session not like 'cs_%' then return false; end if;
  select * into r from public.curso_cupo_reservas where id=p_id for update;
  if not found or (r.stripe_session_id is not null and r.stripe_session_id<>p_session) then return false; end if;
  if r.estado='pagada' then return p_estado in ('pagada','pendiente'); end if;
  if r.estado='expirada' then return p_estado='expirada'; end if;
  update public.curso_cupo_reservas set stripe_session_id=p_session,estado=p_estado,
    confirmado_en=case when p_estado='pagada' then now() else null end where id=p_id;
  return true;
end $$;

revoke all on function public.curso_cupo_estado(text) from public,anon,authenticated;
revoke all on function public.curso_cupo_reservar(text,uuid,text,integer,jsonb) from public,anon,authenticated;
revoke all on function public.curso_cupo_confirmar(uuid,text,text) from public,anon,authenticated;
grant execute on function public.curso_cupo_estado(text), public.curso_cupo_reservar(text,uuid,text,integer,jsonb), public.curso_cupo_confirmar(uuid,text,text) to service_role;
-- Configuration is deliberately DISABLED, no live checkout or legacy stripe_price_id assignment.
insert into public.curso_cupos(curso_id,habilitado,aforo,preventa_plazas,preventa_precio,ordinario_precio,preventa_stripe,ordinario_stripe)
select id,false,30,10,9999,12000,'price_1Upl62HNhJoaZt9R5jNhYWcK','price_1Upl71HNhJoaZt9RXBa5Ryic'
from public.cursos where slug='scouting-del-analisis-al-plan-de-partido';
