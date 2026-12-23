-- Compra y evento durable en una única transacción. No se reenvían compras históricas.
create table public.course_purchase_events (
  session_id text primary key,
  compra_id integer not null references public.compras(id) on delete cascade,
  payload jsonb not null,
  needs_access_email boolean not null default false,
  hub_status text check (hub_status in ('queued','disabled')),
  fallback_started_at timestamptz,
  completed_at timestamptz,
  lease_token uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);
create index course_purchase_events_pending on public.course_purchase_events(next_attempt_at)
  where completed_at is null;
alter table public.course_purchase_events enable row level security;
revoke all on public.course_purchase_events from public, anon, authenticated;
grant select, insert, update on public.course_purchase_events to service_role;
create function public.register_paid_course(p_session_id text, p_user_id uuid, p_course_id integer, p_event jsonb, p_new_account boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_id integer; v_existing_user uuid; v_existing_course integer;
begin
  if p_session_id is null or p_session_id = '' or p_user_id is null or p_course_id is null then
    raise exception 'Missing purchase identity';
  end if;
  insert into public.compras(user_id,curso_id,stripe_session_id)
  values(p_user_id,p_course_id,p_session_id)
  on conflict(stripe_session_id) do nothing returning id into v_id;
  if v_id is null then
    select id,user_id,curso_id into strict v_id,v_existing_user,v_existing_course
    from public.compras where stripe_session_id=p_session_id;
    if v_existing_user is distinct from p_user_id or v_existing_course is distinct from p_course_id then
      raise exception 'Conflicting purchase';
    end if;
    return exists(select 1 from public.course_purchase_events where session_id=p_session_id);
  end if;
  if p_event is null then return false; end if;
  insert into public.course_purchase_events(session_id,compra_id,payload,needs_access_email)
  values(p_session_id,v_id,p_event,p_new_account);
  return true;
end;
$$;
revoke all on function public.register_paid_course(text,uuid,integer,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.register_paid_course(text,uuid,integer,jsonb,boolean) to service_role;
