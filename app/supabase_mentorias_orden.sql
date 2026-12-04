alter table public.mentoria_servicios
  add column if not exists orden integer not null default 0 check (orden >= 0);

with numbered as (
  select id, row_number() over (order by created_at asc, id asc) as next_orden
  from public.mentoria_servicios
)
update public.mentoria_servicios as service
set orden = numbered.next_orden
from numbered
where service.id = numbered.id
  and service.orden = 0;
