-- Run only against an isolated fixture database, never production.
begin;
insert into public.lecciones_curso(id) values (1);
insert into public.lecciones_directo(leccion_id,zoom_meeting_id,fecha_inicio) values (1,'000000000','2027-01-19T19:00:00+01:00');
do $$
begin
  if has_table_privilege('authenticated','public.lecciones_directo','SELECT') or has_table_privilege('anon','public.lecciones_directo','INSERT') then
    raise exception 'Schedule exposed to public';
  end if;
  if not has_table_privilege('service_role','public.lecciones_directo','INSERT') then raise exception 'Service role missing grants'; end if;
  begin
    update public.lecciones_directo set duracion_minutos=0 where leccion_id=1;
    raise exception 'Invalid duration accepted';
  exception when check_violation then null; end;
  begin
    update public.lecciones_directo set estado='wrong' where leccion_id=1;
    raise exception 'Invalid status accepted';
  exception when check_violation then null; end;
  delete from public.lecciones_curso where id=1;
  if exists(select from public.lecciones_directo where leccion_id=1) then raise exception 'FK missing cascade'; end if;
end $$;
rollback;
