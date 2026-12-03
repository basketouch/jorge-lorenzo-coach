-- Registro de los correos que envía el código de la web (acceso tras compra, acceso manual, emails del panel
-- de admin y avisos internos). Lo escribe src/lib/send-email.ts. Sirve para ver de un vistazo qué se envió y,
-- sobre todo, qué falló (por ejemplo, un comprador que no recibió su acceso).
--
-- Se aplica una vez en el proyecto de Supabase «Jorge Lorenzo Coach». El código de la web funciona igual si
-- esta tabla todavía no existe (la anotación falla en silencio y el envío no se ve afectado).

create table if not exists public.email_envios (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  tipo text not null,
  proveedor text not null,
  destinatario text not null,
  asunto text,
  estado text not null check (estado in ('enviado', 'fallido')),
  id_proveedor text,
  error text
);

create index if not exists email_envios_created_idx on public.email_envios (created_at desc);
create index if not exists email_envios_estado_idx on public.email_envios (estado, created_at desc);

-- Sin políticas: solo el rol de servicio (la web, desde el servidor) puede leer y escribir.
alter table public.email_envios enable row level security;
