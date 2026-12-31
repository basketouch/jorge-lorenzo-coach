create table public.scouting_cut_codes(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique default ('SCOUTING'||upper(left(replace(gen_random_uuid()::text,'-',''),16))),
 created_at timestamptz not null default now()
);
alter table public.scouting_cut_codes enable row level security;
revoke all on public.scouting_cut_codes from public,anon,authenticated;
grant select on public.scouting_cut_codes to service_role;
create function public.issue_scouting_cut_code() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.scouting_cut_codes(user_id) values(new.user_id) on conflict(user_id) do nothing;
 return new;
end;
$$;
revoke execute on function public.issue_scouting_cut_code() from public,anon,authenticated;
create trigger scouting_cut_enrollment after insert or update of user_id,curso_id on public.compras
for each row when (new.curso_id=6 and new.user_id is not null)
execute function public.issue_scouting_cut_code();
insert into public.scouting_cut_codes(user_id)
select distinct user_id from public.compras where curso_id=6 and user_id is not null on conflict(user_id) do nothing;
