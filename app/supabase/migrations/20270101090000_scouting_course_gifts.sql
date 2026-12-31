-- Additive, service-role-only self-service Scouting gifts.
-- The web server verifies the Stripe signature, paid status, course, amount, and buyer identity
-- before registering a gift. The raw intent, gift token, and recipient email never enter these tables.
-- A pending gift uses the SAME compras row as a standard course purchase, with no user_id until redeemed.
create table public.gift_checkout_intents (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  attribution jsonb not null default '{}'::jsonb check (jsonb_typeof(attribution) = 'object'),
  created_at timestamptz not null default now()
);
create table public.course_gifts (
  id uuid primary key default gen_random_uuid(),
  compra_id integer not null unique references public.compras(id) on delete cascade,
  buyer_user_id uuid references auth.users(id) on delete set null,
  intent_hash text not null references public.gift_checkout_intents(token_hash),
  state text not null default 'pending' check (state in ('pending','issued','redeemed','revoked')),
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  email_hash text check (email_hash ~ '^[0-9a-f]{64}$'),
  email_key_version integer check (email_key_version > 0),
  recipient_name text check (char_length(recipient_name) between 1 and 36),
  dedication text check (char_length(dedication) <= 150),
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (state not in ('issued','redeemed') or
    (token_hash is not null and email_hash is not null and email_key_version is not null and recipient_name is not null and dedication is not null)),
  check (state <> 'redeemed' or redeemed_at is not null)
);
-- Records out-of-order cancellation/refund notifications before the paid webhook has arrived.
create table public.gift_revoked_sessions (
  session_id text primary key check (session_id <> ''),
  created_at timestamptz not null default now()
);
-- Preserve only the non-personal payment/session identity after the gift order is erased
-- through account deletion. This prevents a delayed paid webhook from recreating access.
create table public.gift_erased_sessions (
  session_id text primary key check (session_id <> ''),
  erased_at timestamptz not null default now()
);
-- Durable, recipient-only enrollment event. No email, name, dedication, token, or payment
-- metadata is copied here. Dispatch resolves the still-redeemed gift and current account.
create table public.gift_recipient_events (
  gift_id uuid primary key references public.course_gifts(id) on delete cascade,
  created_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  completed_at timestamptz,
  last_error text
);
create index gift_recipient_events_pending on public.gift_recipient_events(next_attempt_at)
  where completed_at is null;
-- Cheap DB throttle before calling Stripe or allocating checkout intents. Scope is
-- either the shared global bucket or an opaque server-HMAC client identifier.
create table public.gift_checkout_rate_limits (
  bucket timestamptz not null,
  scope text not null,
  count integer not null,
  primary key(bucket,scope),
  check ((scope='global' and count between 0 and 40) or
    (scope ~ '^client:[0-9a-f]{64}$' and count between 1 and 6))
);
create index course_gifts_buyer_idx on public.course_gifts(buyer_user_id,created_at desc);
alter table public.gift_checkout_intents enable row level security;
alter table public.course_gifts enable row level security;
alter table public.gift_revoked_sessions enable row level security;
alter table public.gift_erased_sessions enable row level security;
alter table public.gift_recipient_events enable row level security;
alter table public.gift_checkout_rate_limits enable row level security;
revoke all on public.gift_checkout_intents, public.course_gifts, public.gift_revoked_sessions, public.gift_recipient_events, public.gift_erased_sessions, public.gift_checkout_rate_limits from public, anon, authenticated;
grant select,insert,update on public.gift_checkout_intents, public.course_gifts, public.gift_revoked_sessions, public.gift_recipient_events to service_role;
grant select on public.gift_erased_sessions to service_role;
grant select,insert,update,delete on public.gift_checkout_rate_limits to service_role;

create function public.reserve_gift_checkout_attempt(p_client_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_bucket timestamptz; v_reserved integer;
begin
  if p_client_hash is null or p_client_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  v_bucket:=date_bin(interval '5 minutes',clock_timestamp(),'2000-01-01 00:00:00+00'::timestamptz);
  -- Bound opportunistic cleanup; the composite PK starts with bucket.
  with expired as (
    select bucket,scope from public.gift_checkout_rate_limits where bucket<v_bucket-interval '24 hours'
    order by bucket,scope limit 100 for update skip locked
  )
  delete from public.gift_checkout_rate_limits r using expired e
   where r.bucket=e.bucket and r.scope=e.scope;
  -- Reserve the shared slot first, serializing concurrent attempts across client hashes.
  insert into public.gift_checkout_rate_limits(bucket,scope,count) values(v_bucket,'global',1)
  on conflict(bucket,scope) do update set count=gift_checkout_rate_limits.count+1
    where gift_checkout_rate_limits.count<40 returning count into v_reserved;
  if v_reserved is null then return false; end if;
  insert into public.gift_checkout_rate_limits(bucket,scope,count) values(v_bucket,'client:'||p_client_hash,1)
  on conflict(bucket,scope) do update set count=gift_checkout_rate_limits.count+1
    where gift_checkout_rate_limits.count<6 returning count into v_reserved;
  if v_reserved is null then
    -- This client was capped: release its tentative shared slot in the same transaction.
    update public.gift_checkout_rate_limits set count=count-1 where bucket=v_bucket and scope='global';
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public.reserve_gift_checkout_attempt(text) from public,anon,authenticated;
grant execute on function public.reserve_gift_checkout_attempt(text) to service_role;


-- Executes before compra deletion (including auth.users cascading deletion), while the gift
-- still exists. Trigger owner alone writes this restricted tombstone. No ordinary purchase
-- is stamped, and no account identifiers, emails, tokens or personal gift fields survive here.
create function public.remember_erased_gift_session()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.stripe_session_id is not null and old.stripe_session_id <> ''
    and exists(select 1 from public.course_gifts where compra_id=old.id) then
    insert into public.gift_erased_sessions(session_id) values(old.stripe_session_id) on conflict do nothing;
  end if;
  return old;
end;
$$;
revoke all on function public.remember_erased_gift_session() from public,anon,authenticated,service_role;
create trigger remember_erased_gift_session before delete on public.compras
for each row execute function public.remember_erased_gift_session();


create function public.register_paid_gift(
  p_session_id text,p_buyer_id uuid,p_course_id integer,p_intent_hash text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_purchase integer; v_gift public.course_gifts%rowtype; v_existing_course integer; v_revoked boolean;
begin
  if p_session_id is null or p_session_id = '' or p_buyer_id is null or p_course_id is distinct from 6
      or p_intent_hash is null or not exists(select 1 from public.gift_checkout_intents where token_hash=p_intent_hash) then
    raise exception 'Invalid gift purchase identity';
  end if;
  -- Serialize with claims, revocations and deletes (including auth.users cascades).
  -- A deletion records its erased tombstone before the compra disappears. The shorter
  -- ordinary purchase path is not changed; it only waits for this transaction as before.
  lock table public.compras in share row exclusive mode;
  if exists(select 1 from public.gift_erased_sessions where session_id=p_session_id) then return null; end if;
  select exists(select 1 from public.gift_revoked_sessions where session_id=p_session_id) into v_revoked;
  insert into public.compras(user_id,curso_id,stripe_session_id)
  values(null,p_course_id,p_session_id)
  on conflict(stripe_session_id) do nothing returning id into v_purchase;
  if v_purchase is not null then
    insert into public.course_gifts(compra_id,buyer_user_id,intent_hash,state,revoked_at)
    values(v_purchase,p_buyer_id,p_intent_hash,case when v_revoked then 'revoked' else 'pending' end,case when v_revoked then now() else null end) returning * into v_gift;
  else
    select id,curso_id into strict v_purchase,v_existing_course from public.compras
      where stripe_session_id=p_session_id;
    select * into v_gift from public.course_gifts where compra_id=v_purchase;
    if not found or v_existing_course is distinct from p_course_id
        or v_gift.buyer_user_id is distinct from p_buyer_id
        or v_gift.intent_hash is distinct from p_intent_hash then
      raise exception 'Conflicting gift purchase';
    end if;
  end if;
  return v_gift.id;
end;
$$;

create function public.issue_course_gift(
  p_gift_id uuid,p_buyer_id uuid,p_token_hash text,p_email_hash text,p_email_key_version integer,
  p_recipient_name text,p_dedication text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_gift public.course_gifts%rowtype;
begin
  if p_buyer_id is null or p_gift_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
      or p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or p_email_key_version is null or p_email_key_version < 1
      or p_recipient_name is null or char_length(p_recipient_name) not between 1 and 36
      or p_dedication is null or char_length(p_dedication) > 150 then return null; end if;
  select * into v_gift from public.course_gifts where id=p_gift_id for update;
  if not found or v_gift.buyer_user_id is distinct from p_buyer_id or v_gift.state not in ('pending','issued')
     or not exists(select 1 from public.compras where id=v_gift.compra_id and curso_id=6 and user_id is null) then return null; end if;
  -- Reissuing rotates the token in one transition; the old token can no longer be claimed.
  update public.course_gifts set state='issued',token_hash=p_token_hash,email_hash=p_email_hash,
    email_key_version=p_email_key_version,recipient_name=p_recipient_name,dedication=p_dedication
  where id=v_gift.id;
  return v_gift.id;
end;
$$;

create function public.claim_course_gift(
  p_token_hash text,p_email_hash text,p_email_key_version integer,p_recipient_id uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_gift public.course_gifts%rowtype; v_course integer; v_owner uuid; v_updated integer;
begin
  if p_recipient_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
      or p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or p_email_key_version is null then return null; end if;
  -- Serialize grants during the short claim transaction, including concurrent ordinary purchase inserts.
  -- Acquisition order is table then gift so replay/registration cannot deadlock with the claim.
  -- No changes to the ordinary checkout RPC or its schema.
  lock table public.compras in share row exclusive mode;
  select * into v_gift from public.course_gifts where token_hash=p_token_hash for update;
  if not found or v_gift.state not in ('issued','redeemed')
      or v_gift.email_hash is distinct from p_email_hash
      or v_gift.email_key_version is distinct from p_email_key_version then return null; end if;
  select curso_id,user_id into v_course,v_owner from public.compras where id=v_gift.compra_id for update;
  if not found or v_course is distinct from 6 then return null; end if;
  if v_gift.state = 'redeemed' then
    if v_owner is distinct from p_recipient_id or v_gift.redeemed_by is distinct from p_recipient_id then return null; end if;
  else
    if v_owner is not null or exists(select 1 from public.compras
      where curso_id=v_course and user_id=p_recipient_id) then return null; end if;
    update public.compras set user_id=p_recipient_id where id=v_gift.compra_id and user_id is null
      returning id into v_updated;
    if v_updated is null then return null; end if;
    update public.course_gifts set state='redeemed',redeemed_by=p_recipient_id,redeemed_at=now() where id=v_gift.id;
  end if;
  -- Enrollment event is committed atomically with entitlement. A same-account retry
  -- can repair a missing event but cannot reset a pending lease or a completed event.
  insert into public.gift_recipient_events(gift_id) values(v_gift.id) on conflict do nothing;
  return jsonb_build_object('gift_id',v_gift.id,'course_id',v_course,
       'recipient_name',v_gift.recipient_name,'dedication',v_gift.dedication);
end;
$$;

-- Server-only transition for a verified cancellation/refund/dispute. No payment API calls here.
create function public.revoke_course_gift(p_session_id text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_gift public.course_gifts%rowtype;
begin
  lock table public.compras in share row exclusive mode;
  if exists(select 1 from public.gift_erased_sessions where session_id=p_session_id) then return true; end if;
  select g.* into v_gift from public.course_gifts g join public.compras p on p.id=g.compra_id
    where p.stripe_session_id=p_session_id for update of g;
  if not found then
    -- Never stamp a known ordinary purchase. If the confirmed gift session does not
    -- exist yet, retain a durable tombstone; subsequent payment registration is revoked.
    if p_session_id is null or p_session_id='' or exists(select 1 from public.compras where stripe_session_id=p_session_id) then return false; end if;
    insert into public.gift_revoked_sessions(session_id) values(p_session_id) on conflict do nothing;
    return true;
  end if;
  insert into public.gift_revoked_sessions(session_id) values(p_session_id) on conflict do nothing;
  -- Cancel unsent enrollment work, including leased events; never recreate a revoked grant.
  update public.gift_recipient_events set completed_at=now(),lease_token=null,lease_until=null,last_error='gift_revoked'
    where gift_id=v_gift.id and completed_at is null;
  if v_gift.state='revoked' then return true; end if;
  -- Null only the entitlement attached to this gift. Never touch other paid purchases.
  if v_gift.state='redeemed' then
    update public.compras set user_id=null where id=v_gift.compra_id and user_id=v_gift.redeemed_by;
  end if;
  update public.course_gifts set state='revoked',revoked_at=now(),token_hash=null,email_hash=null,
    email_key_version=null,recipient_name=null,dedication=null where id=v_gift.id;
  return true;
end;
$$;

revoke all on function public.register_paid_gift(text,uuid,integer,text),
  public.issue_course_gift(uuid,uuid,text,text,integer,text,text),
  public.claim_course_gift(text,text,integer,uuid),public.revoke_course_gift(text)
from public, anon, authenticated;
grant execute on function public.register_paid_gift(text,uuid,integer,text),
  public.issue_course_gift(uuid,uuid,text,text,integer,text,text),
  public.claim_course_gift(text,text,integer,uuid),public.revoke_course_gift(text)
to service_role;

-- Preserve existing launch exclusions, adding the original gift purchaser as a buyer
-- even before the gift is claimed. No recipient data or gift tokens enter CRM analytics.
create or replace function public.course_launch_exclusions(p_slugs text[],p_emails text[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'courses',(select jsonb_agg(slug) from public.cursos where slug=any(p_slugs)),
 'blocked',coalesce((select jsonb_agg(lower(trim(email))) from public.newsletter_subscribers
 where status is distinct from 'active' and lower(trim(email))=any(p_emails)),'[]'::jsonb),
 'buyers',coalesce((select jsonb_agg(jsonb_build_array(x.slug,x.email)) from (
   select c.slug,lower(trim(a.email)) as email from public.compras p
     join public.cursos c on c.id=p.curso_id join auth.users u on u.id=p.user_id
     left join public.usuarios pr on pr.id=p.user_id
     cross join lateral (values (u.email),(pr.email)) a(email)
     where c.slug=any(p_slugs) and lower(trim(a.email))=any(p_emails)
   union
   select c.slug,lower(trim(a.email)) as email from public.course_gifts g
     join public.compras p on p.id=g.compra_id join public.cursos c on c.id=p.curso_id
     join auth.users u on u.id=g.buyer_user_id left join public.usuarios pr on pr.id=g.buyer_user_id
     cross join lateral (values (u.email),(pr.email)) a(email)
     where g.state<>'revoked' and c.slug=any(p_slugs) and lower(trim(a.email))=any(p_emails)
 ) x),'[]'::jsonb))
$$;
revoke all on function public.course_launch_exclusions(text[],text[]) from public, anon, authenticated;
grant execute on function public.course_launch_exclusions(text[],text[]) to service_role;
