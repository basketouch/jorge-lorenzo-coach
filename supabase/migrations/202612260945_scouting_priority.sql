create table public.scouting_priority_seats (
 seat smallint primary key check (seat between 1 and 10),
 reservation uuid not null unique default gen_random_uuid(),
 invitation uuid not null unique references public.course_invitations(token),
 email text not null unique check(email=lower(trim(email))),
 session_id text unique, customer_id text unique, expires_at timestamptz,
 created_at timestamptz not null default now(), paid_at timestamptz,
 check (paid_at is null or session_id is not null)
);
alter table public.scouting_priority_seats enable row level security;
revoke all on public.scouting_priority_seats from public, anon, authenticated;
grant all on public.scouting_priority_seats to service_role;
create function public.reserve_scouting_priority(p_invitation uuid)
returns setof public.scouting_priority_seats language plpgsql security invoker set search_path='' as $$
declare addr text; free_seat smallint;
begin
 perform pg_advisory_xact_lock(61226999);
 select lower(trim(i.email)) into addr from public.course_invitations i
 join public.course_openings o on o.slug=i.slug join public.cursos c on c.slug=i.slug
 where i.token=p_invitation and c.id=6 and c.slug='scouting-del-analisis-al-plan-de-partido'
 and o.phase='priority' and o.ready and now()>=o.priority_at and now()<o.general_at
 and c.activo and c.en_venta and (c.fecha_cierre is null or c.fecha_cierre>now());
 if addr is null or addr='' then return; end if;
 delete from public.scouting_priority_seats where session_id is null and created_at<now()-interval '5 minutes';
 if exists(select from public.scouting_priority_seats where email=addr) then
   return query select * from public.scouting_priority_seats where email=addr and invitation=p_invitation and paid_at is null;
   return;
 end if;
 select n into free_seat from generate_series(1,10) as n where not exists(select from public.scouting_priority_seats where seat=n) order by n limit 1;
 if free_seat is null then return; end if;
 return query insert into public.scouting_priority_seats(seat,invitation,email) values(free_seat,p_invitation,addr) returning *;
end $$;
revoke all on function public.reserve_scouting_priority(uuid) from public, anon, authenticated;
grant execute on function public.reserve_scouting_priority(uuid) to service_role;
