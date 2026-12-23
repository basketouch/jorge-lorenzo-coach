-- One course per edition. Existing Scouting and Laboratorio data stay untouched.
create table public.curso_ediciones (
 curso_id int primary key references public.cursos(id) on delete cascade check (curso_id not in (2,6)),
 nombre text not null check (length(trim(nombre)) between 2 and 72),
 lecciones int[] not null check (cardinality(lecciones) between 1 and 100),
 directo int not null check (directo between 1 and 100),
 grabacion int not null check (grabacion between 1 and 100),
 certificado boolean not null default false
);
alter table public.certificados add column ficha_edicion jsonb;
create table public.curso_asistencia (
 curso_id int not null references public.curso_ediciones on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 leccion_id int not null references public.lecciones_curso on delete cascade,
 primary key (curso_id,user_id,leccion_id)
);
create index curso_asistencia_leccion on public.curso_asistencia(leccion_id);
create index curso_asistencia_usuario on public.curso_asistencia(user_id);
create table public.curso_daily (
 curso_id int not null references public.curso_ediciones on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 leccion_id int not null references public.lecciones_curso on delete cascade, inicio timestamptz not null, minutos int not null check(minutos>0), segundos int not null check(segundos>=0), actualizado timestamptz not null,
 primary key (curso_id,user_id,leccion_id)
);
create index curso_daily_leccion on public.curso_daily(leccion_id);
create index curso_daily_usuario on public.curso_daily(user_id);
create table public.curso_visionado (
 curso_id int not null references public.curso_ediciones on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 leccion_id int not null references public.lecciones_curso on delete cascade, video text not null, duracion int not null check(duracion between 1 and 86400), tramos int4multirange not null default '{}', porcentaje int not null default 0 check(porcentaje between 0 and 100),
 primary key (curso_id,user_id,leccion_id,video)
);
create index curso_visionado_leccion on public.curso_visionado(leccion_id);
create index curso_visionado_usuario on public.curso_visionado(user_id);
alter table public.curso_ediciones enable row level security;
revoke all on public.curso_ediciones from public, anon, authenticated;
grant select,insert,update,delete on public.curso_ediciones to service_role;
alter table public.curso_daily enable row level security;
revoke all on public.curso_daily from public, anon, authenticated;
grant select,insert,update,delete on public.curso_daily to service_role;
alter table public.curso_asistencia enable row level security;
revoke all on public.curso_asistencia from public, anon, authenticated;
grant select,insert,update,delete on public.curso_asistencia to service_role;
alter table public.curso_visionado enable row level security;
revoke all on public.curso_visionado from public, anon, authenticated;
grant select,insert,update,delete on public.curso_visionado to service_role;
create function public.curso_registrar_tramos(leccion int, archivo text, dur int, partes jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare
 alumno uuid := auth.uid();
 curso int;
 nuevos int4multirange;
 vistos int4multirange;
 pct int;
begin
 select e.curso_id into curso from public.curso_ediciones e
 join public.modulos m on m.curso_id=e.curso_id
 join public.lecciones_curso l on l.modulo_id=m.id
 join public.compras c on c.curso_id=e.curso_id and c.user_id=alumno
 where l.id=leccion and leccion=any(e.lecciones) and l.video_id=archivo and archivo<>'';
 if curso is null or dur is null or dur not between 1 and 86400 or jsonb_array_length(partes) not between 1 and 120
 then raise exception 'Acceso o vídeo no válido'; end if;
 select range_agg(int4range((p->>0)::int,(p->>1)::int,'[)')) into nuevos
 from jsonb_array_elements(partes) p where (p->>0)::int>=0 and (p->>1)::int<=dur and (p->>0)::int<(p->>1)::int;
 if nuevos is null or (select sum(upper(r)-lower(r)) from unnest(nuevos) r)>120
 then raise exception 'Tramos no válidos'; end if;
 insert into public.curso_visionado as v(curso_id,user_id,leccion_id,video,duracion,tramos)
 values(curso,alumno,leccion,archivo,dur,nuevos)
 on conflict(curso_id,user_id,leccion_id,video) do update set tramos=v.tramos+excluded.tramos
 where v.duracion=excluded.duracion returning tramos into vistos;
 if vistos is null then raise exception 'Duración incompatible'; end if;
 select floor(sum(upper(r)-lower(r))*100.0/dur)::int into pct from unnest(vistos) r;
 update public.curso_visionado set porcentaje=pct where curso_id=curso and user_id=alumno and leccion_id=leccion and video=archivo;
 return pct;
end $$;
revoke all on function public.curso_registrar_tramos(int,text,int,jsonb) from public,anon;
grant execute on function public.curso_registrar_tramos(int,text,int,jsonb) to authenticated;
