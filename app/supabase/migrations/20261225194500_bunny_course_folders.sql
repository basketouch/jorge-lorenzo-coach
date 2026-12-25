create table public.bunny_course_folders (
  library_id text not null check (library_id ~ '^[0-9]+$'),
  course_id integer not null references public.cursos(id) on delete cascade,
  collection_id uuid,
  reserved_at timestamptz not null default now(),
  primary key (library_id,course_id),
  unique (library_id,collection_id)
);
alter table public.bunny_course_folders enable row level security;
revoke all on public.bunny_course_folders from public,anon,authenticated;
grant select,insert,update on public.bunny_course_folders to service_role;
insert into public.bunny_course_folders(library_id,course_id,collection_id)
select '667464',id,case when id=2 then 'd6cf16d5-e5c2-4241-a035-e5448f306b06'::uuid else '6ea77dc5-2924-40a8-a027-bc73645afc3b'::uuid end
from public.cursos where (id=2 and slug='laboratorio-2526') or (id=4 and slug='en-la-formacion-y-en-la-elite');
