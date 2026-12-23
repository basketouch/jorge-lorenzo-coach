create table public.scouting_daily (
  user_id uuid references auth.users on delete cascade,
  leccion_id integer references public.lecciones_curso on delete cascade check(leccion_id in (222,223,224)),
  inicio timestamptz not null, minutos integer not null,
  segundos integer not null check(segundos>=0),
  actualizado timestamptz not null default now(),
  primary key(user_id,leccion_id)
);
create table public.scouting_visionado (
  user_id uuid references auth.users on delete cascade,
  leccion_id integer references public.lecciones_curso on delete cascade check(leccion_id in (222,223,224)),
  video text not null, duracion integer not null check(duracion between 1 and 86400),
  tramos int4multirange not null default '{}', porcentaje integer default 0,
  primary key(user_id,leccion_id,video)
);
alter table public.scouting_daily enable row level security;
alter table public.scouting_visionado enable row level security;
revoke all on public.scouting_daily,public.scouting_visionado from public,anon,authenticated;
grant select,insert,update,delete on public.scouting_daily,public.scouting_visionado to service_role;

create function public.scouting_registrar_tramos(leccion integer, archivo text, dur integer, partes jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare
  alumno uuid := auth.uid();
  nuevos int4multirange;
  vistos int4multirange;
  pct int;
begin
  if alumno is null or leccion not in (222,223,224) or dur not between 1 and 86400
    or jsonb_array_length(partes) not between 1 and 120
    or not exists(select 1 from public.compras where curso_id=6 and user_id=alumno)
    or not exists(select 1 from public.lecciones_curso where id=leccion and video_id::text=archivo and archivo<>'')
  then raise exception 'Acceso o vídeo no válido'; end if;
  select range_agg(int4range((p->>0)::int,(p->>1)::int,'[)')) into nuevos
    from jsonb_array_elements(partes) p where (p->>0)::int>=0 and (p->>1)::int<=dur and (p->>0)::int<(p->>1)::int;
  if nuevos is null or (select sum(upper(r)-lower(r)) from unnest(nuevos) r)>120
  then raise exception 'Tramos no válidos'; end if;
  insert into public.scouting_visionado as v(user_id,leccion_id,video,duracion,tramos)
    values(alumno,leccion,archivo,dur,nuevos)
    on conflict(user_id,leccion_id,video) do update set tramos=v.tramos+excluded.tramos
    where v.duracion=excluded.duracion returning tramos into vistos;
  if vistos is null then raise exception 'Duración incompatible'; end if;
  select floor(sum(upper(r)-lower(r))*100.0/dur)::int into pct from unnest(vistos) r;
  update public.scouting_visionado set porcentaje=pct where user_id=alumno and leccion_id=leccion and video=archivo;
  return pct;
end $$;
revoke all on function public.scouting_registrar_tramos(integer,text,integer,jsonb) from public,anon;
grant execute on function public.scouting_registrar_tramos(integer,text,integer,jsonb) to authenticated;