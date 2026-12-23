create table public.scouting_asistencia (
  user_id uuid not null references auth.users(id) on delete cascade,
  leccion_id integer not null references public.lecciones_curso(id) on delete cascade check(leccion_id in (222,223,224)),
  primary key(user_id, leccion_id)
);
alter table public.scouting_asistencia enable row level security;
revoke all on public.scouting_asistencia from public, anon, authenticated;
grant select,insert,update,delete on public.scouting_asistencia to service_role;
insert into public.mentoria_servicios(id,slug,titulo,descripcion,duracion_minutos,descanso_minutos,acceso,curso_id,activo,temas_titulo,temas,orden)
values ('ca8430f9-0951-4512-a56f-21851c26a413','clase-individual-scouting-2027','Clase individual de Scouting','Elige una hora para trabajar conmigo por videollamada. Puedes traer un partido de tu equipo o una duda sobre cómo preparar al próximo rival. Incluida en la primera edición de Scouting.',45,15,'alumnos',6,true,'¿Qué podemos trabajar?', '["Selección de clips","Análisis del rival","Plan de partido para tu equipo"]'::jsonb,5);
create unique index scouting_una_clase_por_alumno on public.mentoria_reservas(usuario_id)
where servicio_id='ca8430f9-0951-4512-a56f-21851c26a413' and estado in ('confirmada','realizada');