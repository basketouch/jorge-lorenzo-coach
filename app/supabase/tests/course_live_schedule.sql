begin;

set local role service_role;
do $test$
begin
 if exists(select from public.scouting_horario) or exists(select from public.lecciones_directo where leccion_id in (222,223,224)) then raise exception 'not empty'; end if;
 begin
 insert into public.scouting_horario(curso_id,horas) values(6,array[18,21,19]);
 if not public.scouting_classes_ready() or (select count(*) from public.lecciones_directo where (leccion_id,fecha_inicio) in ((222,'2027-01-17 17:00Z'::timestamptz),(223,'2027-01-20 20:00Z'),(224,'2027-01-24 18:00Z')) and duracion_minutos=120 and acceso_previo_minutos=15)<>3 then raise exception 'wrong slots';end if;
 raise exception 'undo' using errcode='ZX001';
 exception when sqlstate 'ZX001' then null;
 end;
 perform public.ensure_course_live_schedule(6,array[223],array['2027-01-20 18:00Z'::timestamptz],120,15,false);
 begin
 insert into public.scouting_horario(curso_id,horas) values(6,array[18,21,19]);
 raise exception 'conflict ignored';
 exception when others then if sqlerrm<>'Schedule conflict' then raise;end if;
 end;
 if exists(select from public.scouting_horario) or exists(select from public.lecciones_directo where leccion_id in (222,224)) then raise exception 'partial';end if;
end $test$;
rollback; select 'OK' as result;
