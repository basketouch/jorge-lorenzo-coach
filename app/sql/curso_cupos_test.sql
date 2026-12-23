-- Prueba transaccional SOLO en una base aislada, tras aplicar curso_cupos.sql.
-- Requiere que el curso de scouting exista y siga deshabilitado.
begin;
insert into public.cursos(id,slug,titulo,precio,activo,en_venta) values(-9917,'__test_cupos_rollback__','TEST ROLLBACK',9999,true,true);
insert into public.curso_cupos values(-9917,true,30,10,9999,12000,'price_test_early','price_test_regular');
do $test$
declare i integer; id uuid; res jsonb; first_id uuid; second_id uuid; next_id uuid;
begin
  if public.curso_cupo_estado('scouting-del-analisis-al-plan-de-partido')->>'estado'<>'cerrado' then raise exception 'draft not closed'; end if;
  if has_function_privilege('anon','public.curso_cupo_reservar(text,uuid,text,integer,jsonb)','EXECUTE') then raise exception 'anon execute granted'; end if;
  if has_table_privilege('authenticated','public.curso_cupo_reservas','SELECT') then raise exception 'private reservations exposed'; end if;
  for i in 1..10 loop
    id:=gen_random_uuid(); if i=1 then first_id:=id; elsif i=2 then second_id:=id; end if;
    res:=public.curso_cupo_reservar('__test_cupos_rollback__',id,lpad(i::text,64,'0'),9999,'{}');
    if res->>'estado'<>'reservada' then raise exception 'early %: %',i,res; end if;
  end loop;
  if public.curso_cupo_estado('__test_cupos_rollback__')->>'estado'<>'espera' then raise exception '11th pending allowed'; end if;
  if public.curso_cupo_reservar('__test_cupos_rollback__',first_id,lpad('1',64,'0'),9999,'{}')->>'estado'<>'reservada' then raise exception 'idempotency'; end if;
  if public.curso_cupo_reservar('__test_cupos_rollback__',gen_random_uuid(),lpad('1',64,'0'),9999,'{}')->>'estado'<>'duplicada' then raise exception 'duplicate email'; end if;
  if not public.curso_cupo_confirmar(first_id,'cs_test_expired','expirada') then raise exception 'expiry'; end if;
  if public.curso_cupo_estado('__test_cupos_rollback__')->>'precio'<>'9999' then raise exception 'early seat not released'; end if;
  next_id:=gen_random_uuid();
  res:=public.curso_cupo_reservar('__test_cupos_rollback__',next_id,lpad('11',64,'0'),9999,'{}');
  if res->>'estado'<>'reservada' then raise exception 'replacement seat'; end if;
  for id in select rr.id from public.curso_cupo_reservas rr where rr.curso_id=-9917 and rr.estado='pendiente' loop
    if not public.curso_cupo_confirmar(id,'cs_test_'||id::text,'pagada') then raise exception 'confirm'; end if;
    if not public.curso_cupo_confirmar(id,'cs_test_'||id::text,'pagada') then raise exception 'duplicate webhook'; end if;
    if public.curso_cupo_confirmar(id,'cs_test_other','pagada') then raise exception 'foreign session'; end if;
  end loop;
  if public.curso_cupo_estado('__test_cupos_rollback__')->>'precio'<>'12000' then raise exception '11th price'; end if;
  if public.curso_cupo_reservar('__test_cupos_rollback__',gen_random_uuid(),lpad('12',64,'0'),9999,'{}')->>'estado'<>'precio_cambiado' then raise exception 'old price accepted'; end if;
  for i in 12..31 loop
    id:=gen_random_uuid(); res:=public.curso_cupo_reservar('__test_cupos_rollback__',id,lpad(i::text,64,'0'),12000,'{}');
    if res->>'estado'<>'reservada' then raise exception 'ordinary %: %',i,res; end if;
    if not public.curso_cupo_confirmar(id,'cs_test_'||id::text,'pagada') then raise exception 'ordinary confirm'; end if;
  end loop;
  if public.curso_cupo_estado('__test_cupos_rollback__')->>'estado'<>'agotado' then raise exception '31st allowed'; end if;
  if public.curso_cupo_reservar('__test_cupos_rollback__',gen_random_uuid(),lpad('32',64,'0'),12000,'{}')->>'estado'<>'agotado' then raise exception '31st reserved'; end if;
end $test$;
select public.curso_cupo_estado('__test_cupos_rollback__') as test_result;
rollback;