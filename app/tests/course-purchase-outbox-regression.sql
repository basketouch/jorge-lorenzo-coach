-- Ejecutar después del fixture y la migración.
set role service_role;
do $$
declare a uuid := '11111111-1111-1111-1111-111111111111';
declare b uuid := '22222222-2222-2222-2222-222222222222';
declare payload_fixture jsonb := '{"stripeSessionId":"cs_live_new","email":"nobody@example.invalid"}';
declare actual jsonb;
declare n integer;
begin
  if public.register_paid_course('cs_live_new',a,1,payload_fixture,true) is distinct from true then raise exception 'new purchase missing outbox'; end if;
  select count(*) into n from public.compras where stripe_session_id='cs_live_new';
  if n<>1 then raise exception 'new purchase count'; end if;
  select payload into actual from public.course_purchase_events where session_id='cs_live_new';
  if actual is distinct from '{"stripeSessionId":"cs_live_new","email":"nobody@example.invalid"}'::jsonb then raise exception 'payload mismatch'; end if;
  if public.register_paid_course('cs_live_new',a,1,'{}'::jsonb,false) is distinct from true then raise exception 'idempotent purchase missing outbox'; end if;
  select count(*) into n from public.course_purchase_events where session_id='cs_live_new' and needs_access_email;
  if n<>1 then raise exception 'duplicate event or mutated account state'; end if;
  select payload into actual from public.course_purchase_events where session_id='cs_live_new';
  if actual is distinct from '{"stripeSessionId":"cs_live_new","email":"nobody@example.invalid"}'::jsonb then raise exception 'payload changed on retry'; end if;
  begin
    perform public.register_paid_course('cs_live_new',b,1,'{}'::jsonb,false);
    raise exception 'expected identity conflict not raised';
  exception when others then if sqlerrm<>'Conflicting purchase' then raise; end if;
  end;
  begin
    perform public.register_paid_course('cs_live_new',a,6,'{}'::jsonb,false);
    raise exception 'expected course conflict not raised';
  exception when others then if sqlerrm<>'Conflicting purchase' then raise; end if;
  end;
  begin
    perform public.register_paid_course('cs_live_missing_uid',a,1,'{}'::jsonb,false);
    raise exception 'expected legacy null conflict not raised';
  exception when others then if sqlerrm<>'Conflicting purchase' then raise; end if;
  end;
  if public.register_paid_course('cs_live_legacy',a,1,'{}'::jsonb,false) is distinct from false then raise exception 'legacy purchase unexpectedly queued'; end if;
  if public.register_paid_course('cs_test_fixture',a,6,null,true) is distinct from false then raise exception 'test purchase unexpectedly queued'; end if;
  select count(*) into n from public.compras where stripe_session_id='cs_test_fixture';
  if n<>1 then raise exception 'test purchase absent'; end if;
  begin
    perform public.register_paid_course('cs_live_invalid',null,1,'{}'::jsonb,false);
    raise exception 'expected missing identity not raised';
  exception when others then if sqlerrm<>'Missing purchase identity' then raise; end if;
  end;
  -- Fallo entre compra y evento: ambas operaciones deben revertirse, no quedar una compra sin evento.
  begin
    perform public.register_paid_course('cs_live_atomic_failure',a,1,'{}'::jsonb,null);
    raise exception 'expected outbox insert failure not raised';
  exception when not_null_violation then null;
  end;
  if exists(select from public.compras where stripe_session_id='cs_live_atomic_failure') then raise exception 'purchase persisted without outbox'; end if;
  select count(*) into n from public.course_purchase_events;
  if n<>1 then raise exception 'unexpected events'; end if;
end $$;
reset role;
do $$
begin
  if has_table_privilege('authenticated','public.course_purchase_events','select') or has_table_privilege('anon','public.course_purchase_events','select') then
    raise exception 'outbox exposed to clients';
  end if;
  if has_function_privilege('authenticated','public.register_paid_course(text,uuid,integer,jsonb,boolean)','execute') or
     has_function_privilege('anon','public.register_paid_course(text,uuid,integer,jsonb,boolean)','execute') then
    raise exception 'purchase RPC exposed to clients';
  end if;
  delete from public.compras where stripe_session_id='cs_live_new';
  if exists(select from public.course_purchase_events where session_id='cs_live_new') then raise exception 'orphan outbox event'; end if;
end $$;
select 'course purchase outbox regression passed' as result;
