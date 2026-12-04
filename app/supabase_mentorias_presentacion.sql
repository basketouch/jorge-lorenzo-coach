-- Contenido visual y editorial editable para cada servicio de mentoría.
alter table public.mentoria_servicios
  add column if not exists imagen_url text,
  add column if not exists imagen_alt text,
  add column if not exists temas_titulo text,
  add column if not exists temas jsonb not null default '[]'::jsonb,
  add column if not exists temas_cierre text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mentoria-imagenes',
  'mentoria-imagenes',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

update public.mentoria_servicios
set
  imagen_url = coalesce(imagen_url, '/fotos/jorge-formacion-fiba.jpeg'),
  imagen_alt = coalesce(imagen_alt, 'Jorge Lorenzo impartiendo una formación de baloncesto'),
  temas_titulo = coalesce(temas_titulo, '¿Qué podemos trabajar?'),
  temas = case when jsonb_array_length(temas) = 0 then '[
    "Ajustes y dudas en defensa",
    "Cómo generar ventajas en ataque",
    "Scouting y preparación de partidos",
    "Diseño de entrenamientos y tareas",
    "Gestión de equipo, roles y comunicación"
  ]'::jsonb else temas end,
  temas_cierre = coalesce(temas_cierre, 'Trae una situación real de tu equipo y la trabajamos juntos.')
where slug = 'mentoria-entrenadores';
