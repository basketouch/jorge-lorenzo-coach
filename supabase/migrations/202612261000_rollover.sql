alter table public.course_openings
 add column capacity integer,
 add column priority_capacity integer,
 add column general_cents integer,
 add column rollover_pending boolean not null default false,
 add constraint opening_capacity_check check (
 (capacity is null and priority_capacity is null and general_cents is null) or
 (capacity is not null and priority_capacity is not null and general_cents is not null and
 capacity between 2 and 10000 and priority_capacity between 1 and capacity-1 and general_cents>0)
 );
update public.course_openings set capacity=30,priority_capacity=10,general_cents=12000
where slug='scouting-del-analisis-al-plan-de-partido' and phase='waiting';

-- Serialize the change of phase with the final private reservation, including one in flight.
create function public.scouting_capacity_snapshot() returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.course_openings; used int; waiting int;
begin
 perform pg_advisory_xact_lock(61226999);
 select * into strict p from public.course_openings where slug='scouting-del-analisis-al-plan-de-partido';
 select count(*),count(*) filter(where paid_at is null) into used,waiting from public.scouting_priority_seats;
 return jsonb_build_object('general',clock_timestamp()>=p.general_at,'capacity',p.capacity,'priority',p.priority_capacity,'amount',p.general_cents,'used',used,'held',waiting);
end $$;
revoke all on function public.scouting_capacity_snapshot() from public,anon,authenticated;
grant execute on function public.scouting_capacity_snapshot() to service_role;
create table public.course_seats(
 reservation uuid primary key default gen_random_uuid(),slug text not null references public.course_openings(slug),
 priority boolean not null, invitation uuid unique references public.course_invitations(token),
 session_id text unique,created_at timestamptz not null default now(),expires_at timestamptz,paid_at timestamptz,
 check(priority=(invitation is not null)),check(paid_at is null or session_id is not null)
);
create index course_seats_slug on public.course_seats(slug);
alter table public.course_seats enable row level security;
revoke all on public.course_seats from public,anon,authenticated;
grant all on public.course_seats to service_role;

create function public.reserve_course_seat(p_slug text,p_priority boolean,p_invitation uuid)
returns setof public.course_seats language plpgsql security invoker set search_path='' as $$
declare p public.course_openings; used int;
begin
 select * into p from public.course_openings where slug=p_slug for update;
 if not found or p_slug='scouting-del-analisis-al-plan-de-partido' or p.capacity is null or not p.ready
  or not exists(select from public.cursos where slug=p_slug and activo and en_venta and (fecha_cierre is null or fecha_cierre>clock_timestamp())) then return; end if;
 if p_priority then
  if p.phase<>'priority' or clock_timestamp()<p.priority_at or clock_timestamp()>=p.general_at or
   not exists(select from public.course_invitations where token=p_invitation and slug=p_slug) then return; end if;
 elsif p.phase<>'general' or clock_timestamp()<p.general_at or p_invitation is not null then return;
 end if;
 delete from public.course_seats where slug=p_slug and session_id is null and created_at<clock_timestamp()-interval '5 minutes';
 if p_priority and exists(select from public.course_seats where invitation=p_invitation) then
  return query select * from public.course_seats where invitation=p_invitation and paid_at is null;
  return;
 end if;
 select count(*) into used from public.course_seats where slug=p_slug;
 if used >= (case when p_priority then p.priority_capacity else p.capacity end) then return; end if;
 return query insert into public.course_seats(slug,priority,invitation) values(p_slug,p_priority,p_invitation) returning *;
end $$;
revoke all on function public.reserve_course_seat(text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.reserve_course_seat(text,boolean,uuid) to service_role;
create or replace function public.reserve_scouting_priority(p_invitation uuid)
returns setof public.scouting_priority_seats language plpgsql security invoker set search_path='' as $$
declare addr text; free_seat smallint;
begin
 perform pg_advisory_xact_lock(61226999);
 select lower(trim(i.email)) into addr from public.course_invitations i
 join public.course_openings o on o.slug=i.slug join public.cursos c on c.slug=i.slug
 where i.token=p_invitation and c.id=6 and c.slug='scouting-del-analisis-al-plan-de-partido'
 and o.phase='priority' and o.ready and clock_timestamp()>=o.priority_at and clock_timestamp()<o.general_at
 and c.activo and c.en_venta and (c.fecha_cierre is null or c.fecha_cierre>clock_timestamp());
 if addr is null or addr='' then return; end if;
 delete from public.scouting_priority_seats where session_id is null and created_at<clock_timestamp()-interval '5 minutes';
 if exists(select from public.scouting_priority_seats where email=addr) then
   return query select * from public.scouting_priority_seats where email=addr and invitation=p_invitation and paid_at is null;
   return;
 end if;
 select n into free_seat from generate_series(1,10) as n where not exists(select from public.scouting_priority_seats where seat=n) order by n limit 1;
 if free_seat is null then return; end if;
 return query insert into public.scouting_priority_seats(seat,invitation,email) values(free_seat,p_invitation,addr) returning *;
end $$;
