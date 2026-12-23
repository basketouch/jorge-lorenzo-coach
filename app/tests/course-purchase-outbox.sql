-- Fixture aislado para PostgreSQL/PGlite. Usar una DB temporal sin tablas.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create table public.cursos(id integer primary key);
create table public.compras(
 id serial primary key,
 user_id uuid references auth.users(id) on delete cascade,
 curso_id integer references public.cursos(id),
 stripe_session_id text unique,
 created_at timestamptz default now()
);
grant usage on schema public to service_role;
grant select,insert,update on public.compras to service_role;
grant usage,select on sequence compras_id_seq to service_role;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
insert into public.cursos values (1),(6);
insert into public.compras(user_id,curso_id,stripe_session_id) values
 ('11111111-1111-1111-1111-111111111111',1,'cs_live_legacy'),(null,1,'cs_live_missing_uid');
