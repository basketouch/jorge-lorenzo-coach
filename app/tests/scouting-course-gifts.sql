-- Run only against an isolated empty PostgreSQL/PGlite database.
-- Load fixture: course-purchase-outbox.sql, then the short fixture additions below,
-- then 20261223111258_course_purchase_outbox.sql and 20270101090000_scouting_course_gifts.sql;
-- then execute the ASSERT block in this file. For a Node harness, load sections split at the standalone marker below.
alter table auth.users add column email text;
update auth.users set email=case when id='11111111-1111-1111-1111-111111111111' then 'buyer@example.invalid' else 'recipient@example.invalid' end;
insert into auth.users(id,email) values ('33333333-3333-3333-3333-333333333333','wrong@example.invalid'),('44444444-4444-4444-4444-444444444444','duplicate@example.invalid');
alter table public.cursos add column slug text;
update public.cursos set slug=case when id=6 then 'scouting' else 'other' end;
create table public.usuarios(id uuid primary key,email text);
create table public.newsletter_subscribers(email text,status text);
-- ASSERTIONS
-- permissions: neither ordinary auth role may read/operate gift records.
do $$
begin
  if has_table_privilege('authenticated','public.course_gifts','select') or has_table_privilege('anon','public.course_gifts','select')
    or has_table_privilege('anon','public.gift_recipient_events','select')
    or has_table_privilege('authenticated','public.gift_recipient_events','insert')
    or has_table_privilege('anon','public.gift_erased_sessions','select')
    or has_table_privilege('authenticated','public.gift_erased_sessions','select')
    or has_table_privilege('service_role','public.gift_erased_sessions','insert')
    or has_table_privilege('anon','public.gift_checkout_rate_limits','select')
    or has_table_privilege('authenticated','public.gift_checkout_rate_limits','insert') then
    raise exception 'Gift table unexpectedly exposed';
  end if;
  if has_function_privilege('anon','public.claim_course_gift(text,text,integer,uuid)','execute')
    or has_function_privilege('authenticated','public.issue_course_gift(uuid,uuid,text,text,integer,text,text)','execute')
    or has_function_privilege('authenticated','public.register_paid_gift(text,uuid,integer,text)','execute')
    or has_function_privilege('anon','public.remember_erased_gift_session()','execute')
    or has_function_privilege('authenticated','public.remember_erased_gift_session()','execute')
    or has_function_privilege('anon','public.reserve_gift_checkout_attempt(text)','execute')
    or has_function_privilege('authenticated','public.reserve_gift_checkout_attempt(text)','execute') then
    raise exception 'Gift RPC unexpectedly exposed';
  end if;
end $$;
set role service_role;
do $$
declare buyer constant uuid:='11111111-1111-1111-1111-111111111111'; recipient constant uuid:='22222222-2222-2222-2222-222222222222';
 wrong_user constant uuid:='33333333-3333-3333-3333-333333333333'; duplicate_user constant uuid:='44444444-4444-4444-4444-444444444444';
 intent constant text:=repeat('1',64); token constant text:=repeat('2',64); rotated constant text:=repeat('3',64); email_digest constant text:=repeat('4',64);
 token2 constant text:=repeat('5',64); v_gift uuid; v_gift2 uuid; v_result jsonb; v_failed boolean;
begin
  insert into public.gift_checkout_intents(token_hash) values(intent);
  v_gift:=public.register_paid_gift('mock_gift_payment',buyer,6,intent);
  if v_gift is null or v_gift is distinct from public.register_paid_gift('mock_gift_payment',buyer,6,intent) then raise exception 'Registration not idempotent'; end if;
  if (select count(*) from public.compras where stripe_session_id='mock_gift_payment' and user_id is null)<>1 then raise exception 'Buyer already enrolled'; end if;
  v_failed:=false; begin perform public.register_paid_gift('mock_gift_payment',wrong_user,6,intent); exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Unexpected different buyer accepted'; end if;
  v_failed:=false; begin perform public.register_paid_gift('mock_gift_payment_bad',buyer,1,intent); exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Other course accepted'; end if;
  if public.issue_course_gift(v_gift,wrong_user,token,email_digest,1,'Coach','Hola') is not null then raise exception 'Wrong buyer allowed'; end if;
  if public.issue_course_gift(v_gift,buyer,token,email_digest,1,'Coach','Hola') is distinct from v_gift then raise exception 'Issue failed'; end if;
  if public.claim_course_gift(token,repeat('9',64),1,wrong_user) is not null then raise exception 'Wrong email accepted'; end if;
  if public.issue_course_gift(v_gift,buyer,rotated,email_digest,1,'Coach','Nueva dedicatoria') is distinct from v_gift then raise exception 'Rotation failed'; end if;
  if public.claim_course_gift(token,email_digest,1,recipient) is not null then raise exception 'Old token accepted'; end if;
  if public.claim_course_gift(rotated,email_digest,2,recipient) is not null then raise exception 'Wrong key version accepted'; end if;
  if public.claim_course_gift(rotated,email_digest,1,null) is not null then raise exception 'Unauthenticated accepted'; end if;
  if exists(select 1 from public.gift_recipient_events where gift_id=v_gift) then raise exception 'Outbox populated before successful claim'; end if;
  v_result:=public.claim_course_gift(rotated,email_digest,1,recipient);
  if v_result is null or v_result->>'dedication' <> 'Nueva dedicatoria' then raise exception 'Successful redemption failed'; end if;
  if (select count(*) from public.gift_recipient_events where gift_id=v_gift and completed_at is null)<>1 then raise exception 'Missing enrollment event'; end if;
  update public.gift_recipient_events set lease_token='11111111-1111-1111-1111-111111111111',lease_until=now()+interval '1 minute' where gift_id=v_gift;
  if public.claim_course_gift(rotated,email_digest,1,recipient) is distinct from v_result then raise exception 'Claim retry not idempotent'; end if;
  if (select count(*) from public.gift_recipient_events where gift_id=v_gift and completed_at is null and lease_token='11111111-1111-1111-1111-111111111111')<>1 then raise exception 'Claim retry duplicated or reset outbox'; end if;
  if public.claim_course_gift(rotated,email_digest,1,wrong_user) is not null then raise exception 'Token replay with other recipient accepted'; end if;
  if public.issue_course_gift(v_gift,buyer,token,email_digest,1,'Coach','Hola') is not null then raise exception 'Claimed token rotated'; end if;
  if public.register_paid_gift('mock_gift_payment',buyer,6,intent) is distinct from v_gift then raise exception 'Webhook replay after claim failed'; end if;
  if (select count(*) from public.compras where stripe_session_id='mock_gift_payment' and user_id=recipient and curso_id=6)<>1 then raise exception 'Wrong enrolments'; end if;
  if not (public.course_launch_exclusions(array['scouting'],array['buyer@example.invalid','recipient@example.invalid'])->'buyers' @> '[["scouting","buyer@example.invalid"],["scouting","recipient@example.invalid"]]'::jsonb) then raise exception 'Campaign exclusion missing'; end if;
  -- Ordinary RPC unaffected; an existing recipient course purchase prevents duplicate gift consumption.
  perform public.register_paid_course('mock_normal',duplicate_user,6,null,false);
  v_gift2:=public.register_paid_gift('mock_gift_payment_2',buyer,6,intent);
  perform public.issue_course_gift(v_gift2,buyer,token2,email_digest,1,'Coach','Hola');
  if public.claim_course_gift(token2,email_digest,1,duplicate_user) is not null then raise exception 'Existing enrolment accepted'; end if;
  if exists(select 1 from public.gift_recipient_events where gift_id=v_gift2) then raise exception 'Unsuccessful claim created enrollment event'; end if;
  if (select state from public.course_gifts where id=v_gift2)<>'issued' then raise exception 'Gift consumed despite conflict'; end if;
  -- Out-of-order cancellation prevents grant but preserves the eventual paid order.
  if not public.revoke_course_gift('mock_revoked_before_paid') then raise exception 'Missing tombstone'; end if;
  v_gift2:=public.register_paid_gift('mock_revoked_before_paid',buyer,6,intent);
  if (select state from public.course_gifts where id=v_gift2) <> 'revoked' then raise exception 'Out-of-order grant risk'; end if;
  if public.issue_course_gift(v_gift2,buyer,token2,email_digest,1,'Coach','Hola') is not null then raise exception 'Revoked payment issued'; end if;
  if public.revoke_course_gift('mock_normal') then raise exception 'Ordinary purchase marked revoked'; end if;
  -- Refund/revocation changes only the matching gift row.
  if not public.revoke_course_gift('mock_gift_payment') or not public.revoke_course_gift('mock_gift_payment') then raise exception 'Revoke retry failed'; end if;
  if public.claim_course_gift(rotated,email_digest,1,recipient) is not null then raise exception 'Revoked token accepted'; end if;
  if (select count(*) from public.gift_recipient_events where gift_id=v_gift and completed_at is not null and lease_token is null and lease_until is null and last_error='gift_revoked')<>1 then raise exception 'Revocation failed to skip pending enrollment'; end if;
  if (select user_id from public.compras where stripe_session_id='mock_gift_payment') is not null then raise exception 'Revoked entitlement remains'; end if;
  if (select user_id from public.compras where stripe_session_id='mock_normal') is distinct from duplicate_user then raise exception 'Ordinary purchase changed'; end if;
end $$;
reset role;

-- Account-deletion regression uses fresh synthetic identities and actual ON DELETE actions.
-- Execute auth.users deletions as privileged fixture owner; service-role API tests remain above.
do $$
declare erased_buyer constant uuid:='55555555-5555-5555-5555-555555555555';
  erased_recipient constant uuid:='66666666-6666-6666-6666-666666666666';
  other_buyer constant uuid:='77777777-7777-7777-7777-777777777777';
  pending uuid; issued uuid; token constant text:=repeat('8',64); email_digest constant text:=repeat('9',64);
  intent constant text:=repeat('1',64);
begin
  insert into auth.users(id,email) values
    (erased_buyer,'delete-buyer@example.invalid'),(erased_recipient,'delete-recipient@example.invalid'),
    (other_buyer,'other-buyer@example.invalid');
  pending:=public.register_paid_gift('mock_delete_pending_buyer',erased_buyer,6,intent);
  issued:=public.register_paid_gift('mock_delete_issued_buyer',erased_buyer,6,intent);
  perform public.issue_course_gift(issued,erased_buyer,token,email_digest,1,'Coach','Hola');
  perform public.register_paid_course('mock_delete_ordinary',erased_buyer,1,null,false);
  delete from auth.users where id=erased_buyer;
  if (select count(*) from public.course_gifts where id in(pending,issued) and buyer_user_id is null)<>2 then
    raise exception 'Gift purchaser deletion lost paid gifts';
  end if;
  if public.issue_course_gift(pending,other_buyer,repeat('7',64),email_digest,1,'Coach','Hola') is not null then
    raise exception 'Orphan gift reassigned to another buyer';
  end if;
  if public.issue_course_gift(pending,erased_buyer,repeat('7',64),email_digest,1,'Coach','Hola') is not null then
    raise exception 'Deleted buyer issued gift';
  end if;
  if public.claim_course_gift(token,email_digest,1,erased_recipient) is null then
    raise exception 'Previously issued gift cannot be claimed after buyer deletion';
  end if;
  delete from auth.users where id=erased_recipient;
  if exists(select 1 from public.course_gifts where id=issued) or exists(select 1 from public.compras where stripe_session_id='mock_delete_issued_buyer') then
    raise exception 'Recipient account deletion retained entitlement';
  end if;
  if not exists(select 1 from public.gift_erased_sessions where session_id='mock_delete_issued_buyer') then
    raise exception 'Erased session tombstone missing';
  end if;
  if public.register_paid_gift('mock_delete_issued_buyer',other_buyer,6,intent) is not null
      or exists(select 1 from public.compras where stripe_session_id='mock_delete_issued_buyer') then
    raise exception 'Delayed paid webhook recreated erased gift';
  end if;
  if not public.revoke_course_gift('mock_delete_issued_buyer') then raise exception 'Refund after erase not acknowledged'; end if;
  if exists(select 1 from public.gift_erased_sessions where session_id='mock_delete_ordinary') then
    raise exception 'Ordinary deletion incorrectly stamped';
  end if;
end $$;

-- Rate limiter: validate opaque digest, per-client and global caps, bounded cleanup.
set role service_role;
do $$
declare bucket_now timestamptz:=date_bin(interval '5 minutes',clock_timestamp(),'2000-01-01 00:00:00+00'::timestamptz);
  client constant text:=repeat('a',64); i integer;
begin
  if public.reserve_gift_checkout_attempt(null) or public.reserve_gift_checkout_attempt('127.0.0.1')
     or public.reserve_gift_checkout_attempt(repeat('A',64)) then raise exception 'Invalid client accepted'; end if;
  if exists(select 1 from public.gift_checkout_rate_limits) then raise exception 'Invalid client wrote rate rows'; end if;
  insert into public.gift_checkout_rate_limits(bucket,scope,count)
    select bucket_now-interval '25 hours','client:'||lpad(to_hex(n),64,'0'),1 from generate_series(1,105) n;
  insert into public.gift_checkout_rate_limits(bucket,scope,count) values(bucket_now-interval '23 hours','global',7);
  for i in 1..6 loop
    if not public.reserve_gift_checkout_attempt(client) then raise exception 'Allowed client attempt rejected'; end if;
    if i=1 and (select count(*) from public.gift_checkout_rate_limits where bucket=bucket_now-interval '25 hours')<>5 then
      raise exception 'Cleanup not bounded at 100';
    end if;
  end loop;
  if exists(select 1 from public.gift_checkout_rate_limits where bucket=bucket_now-interval '25 hours') then
    raise exception 'Expired cleanup did not finish';
  end if;
  if not exists(select 1 from public.gift_checkout_rate_limits where bucket=bucket_now-interval '23 hours') then
    raise exception 'Recent bucket removed';
  end if;
  if public.reserve_gift_checkout_attempt(client) then raise exception 'Seventh client attempt accepted'; end if;
  if (select count from public.gift_checkout_rate_limits where bucket=bucket_now and scope='global')<>6 then
    raise exception 'Rejected client consumed shared slot';
  end if;
  for i in 1..34 loop
    if not public.reserve_gift_checkout_attempt(lpad(to_hex(i),64,'0')) then raise exception 'Allowed global attempt rejected'; end if;
  end loop;
  if public.reserve_gift_checkout_attempt(repeat('b',64)) then raise exception '41st distributed attempt accepted'; end if;
  if (select count from public.gift_checkout_rate_limits where bucket=bucket_now and scope='global')<>40
    or (select sum(count) from public.gift_checkout_rate_limits where bucket=bucket_now and scope like 'client:%')<>40 then
    raise exception 'Global accounting incorrect';
  end if;
  if exists(select 1 from public.gift_checkout_rate_limits where bucket=bucket_now and scope='client:'||repeat('b',64)) then
    raise exception 'Globally blocked client wrote new rows';
  end if;
end $$;
reset role;
