create or replace function public.reserve_scouting_december()
returns setof public.course_seats language plpgsql security invoker set search_path='' as $$
declare course constant text:='scouting-del-analisis-al-plan-de-partido';
begin
 perform pg_advisory_xact_lock(61226999);
 if clock_timestamp() >= timestamptz '2027-01-01 00:00:00 Europe/Madrid'
 or not exists(select from public.course_openings o join public.cursos c using(slug)
 where o.slug=course and c.id=6 and c.activo and c.en_venta and (c.fecha_cierre is null or c.fecha_cierre>clock_timestamp())
 and o.phase='general' and o.ready and o.general_at<=clock_timestamp() and o.capacity=30 and o.priority_capacity=10)
 then return; end if;
 if (select count(*) from public.scouting_priority_seats)+(select count(*) from public.course_seats where slug=course)>=10
 or (select count(*) from public.course_seats where slug=course)>=9 then return; end if;
 return query insert into public.course_seats(slug,priority) values(course,false) returning *;
end $$;
revoke all on function public.reserve_scouting_december() from public,anon,authenticated;
grant execute on function public.reserve_scouting_december() to service_role;
