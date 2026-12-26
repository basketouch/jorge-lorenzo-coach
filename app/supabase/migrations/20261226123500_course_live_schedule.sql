create table public.course_schedule_notices (
  event_key text primary key, created_at timestamptz not null default now(),
  lease_until timestamptz, sent_at timestamptz
);
alter table public.course_schedule_notices enable row level security;
revoke all on public.course_schedule_notices from public,anon,authenticated;
grant select,insert,update on public.course_schedule_notices to service_role;

-- A matching schedule can be reused. Never overwrite another booking.
create function public.ensure_course_live_schedule(p_course int,p_lessons int[],p_starts timestamptz[],p_minutes int,p_early int,p_verify_only boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n int:=cardinality(p_lessons); matches int;
begin
 if n is null or n<1 or cardinality(p_starts) is distinct from n or
   p_minutes is null or p_minutes not between 15 and 480 or p_early is null or p_early not between 0 and 180
   or (select count(*) from public.lecciones_curso l join public.modulos m on m.id=l.modulo_id
       where m.curso_id=p_course and l.id=any(p_lessons))<>n then raise exception 'Invalid course schedule'; end if;
 if not p_verify_only then
   insert into public.lecciones_directo(leccion_id,fecha_inicio,duracion_minutos,acceso_previo_minutos,estado,zoom_meeting_id,zoom_passcode)
   select id,starts,p_minutes,p_early,'programada','000000000','' from unnest(p_lessons,p_starts) s(id,starts)
   order by id on conflict(leccion_id) do nothing;
 end if;
 perform 1 from public.lecciones_directo d join unnest(p_lessons,p_starts) s(id,starts)
   on d.leccion_id=s.id and d.fecha_inicio=s.starts where d.duracion_minutos=p_minutes
   and d.acceso_previo_minutos=p_early and d.estado='programada' for update of d;
 get diagnostics matches = row_count;
 if matches<>n then
   if p_verify_only then return false; end if;
   raise exception 'Schedule conflict';
 end if;
 return true;
end $$;

create function public.scouting_classes_ready() returns boolean language plpgsql security invoker set search_path='' as $$
declare h smallint[];
begin
 select horas into h from public.scouting_horario where curso_id=6;
 if not found then return false; end if;
 return public.ensure_course_live_schedule(6,array[222,223,224],array[
   make_timestamptz(2027,1,17,h[1],0,0,'Europe/Madrid'),
   make_timestamptz(2027,1,20,h[2],0,0,'Europe/Madrid'),
   make_timestamptz(2027,1,24,h[3],0,0,'Europe/Madrid')],120,15,true);
end $$;

create function public.schedule_scouting_classes() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform public.ensure_course_live_schedule(new.curso_id,array[222,223,224],array[
   make_timestamptz(2027,1,17,new.horas[1],0,0,'Europe/Madrid'),
   make_timestamptz(2027,1,20,new.horas[2],0,0,'Europe/Madrid'),
   make_timestamptz(2027,1,24,new.horas[3],0,0,'Europe/Madrid')],120,15,false);
 return new;
end $$;
create trigger schedule_scouting_classes after insert on public.scouting_horario
 for each row execute function public.schedule_scouting_classes();
revoke all on function public.ensure_course_live_schedule(int,int[],timestamptz[],int,int,boolean),public.scouting_classes_ready(),public.schedule_scouting_classes() from public,anon,authenticated;
grant execute on function public.ensure_course_live_schedule(int,int[],timestamptz[],int,int,boolean),public.scouting_classes_ready(),public.schedule_scouting_classes() to service_role;
