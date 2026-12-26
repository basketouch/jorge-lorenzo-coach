-- One seat identity per course and email across both channels.
alter table public.course_invitations add column skool_only boolean not null default false;
create unique index course_invitation_per_mail on public.course_invitations(slug,lower(trim(email)));
create function public.course_invite_mail(p_slug text,p_email text,p_delivery uuid) returns uuid
language sql security invoker set search_path=public as $$
 insert into public.course_invitations(slug,email,delivery_id) values(p_slug,lower(trim(p_email)),p_delivery)
 on conflict (slug,lower(trim(email))) do update set skool_only=false,delivery_id=excluded.delivery_id returning token;
$$;
create table public.skool_checks(
 id uuid primary key, slug text not null, email text not null, origin_key text not null,
 proof text not null, created_at timestamptz not null default now(), attempts int not null default 0,
 used boolean not null default false
);
alter table public.skool_checks enable row level security;
revoke all on public.skool_checks from public,anon,authenticated;
grant select,insert,update,delete on public.skool_checks to service_role;
create index skool_check_age on public.skool_checks(created_at);
create function public.start_skool_check(p_id uuid,p_slug text,p_email text,p_origin text,p_proof text)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select from public.course_openings where slug=p_slug and phase='priority' and ready and now()>=priority_at and now()<general_at) then return false; end if;
 perform pg_advisory_xact_lock(hashtext('skool-ip'),hashtext(p_origin));
 perform pg_advisory_xact_lock(hashtext('skool-member'),hashtext(p_email));
 delete from public.skool_checks where created_at<now()-interval '1 hour';
 if exists(select from public.skool_checks where email=p_email and created_at>now()-interval '1 minute')
 or (select count(*) from public.skool_checks where email=p_email)>=4
 or (select count(*) from public.skool_checks where origin_key=p_origin)>=25 then return false; end if;
 update public.skool_checks set used=true where slug=p_slug and email=p_email;
 insert into public.skool_checks(id,slug,email,origin_key,proof) values(p_id,p_slug,p_email,p_origin,p_proof);
 return true;
end $$;
create function public.finish_skool_check(p_id uuid,p_slug text,p_email text,p_proof text)
returns uuid language plpgsql security invoker set search_path=public as $$
declare matched boolean; result uuid;
begin
 if not exists(select from public.course_openings where slug=p_slug and phase='priority' and ready and now()>=priority_at and now()<general_at) then return null; end if;
 update public.skool_checks set attempts=attempts+1,used=(proof=p_proof)
 where id=p_id and email=p_email and slug=p_slug and not used and attempts<5 and created_at>now()-interval '10 minutes' returning used into matched;
 if matched is not true then return null; end if;
 insert into public.course_invitations(slug,email,delivery_id,skool_only) values(p_slug,p_email,gen_random_uuid(),true)
 on conflict (slug,lower(trim(email))) do update set email=excluded.email returning token into result;
 return result;
end $$;
revoke all on function public.start_skool_check(uuid,text,text,text,text),public.finish_skool_check(uuid,text,text,text),public.course_invite_mail(text,text,uuid) from public,anon,authenticated;
grant execute on function public.start_skool_check(uuid,text,text,text,text),public.finish_skool_check(uuid,text,text,text),public.course_invite_mail(text,text,uuid) to service_role;
