-- =====================================================================
-- MIGRACIÓN AGENDA 09: tipos de cliente que la oficina puede crear
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
--
-- Cada tipo nuevo tiene un nombre y "funciona como" uno de los tipos base
-- (industrial, tripulacion, diplomacia, hotel, variable), que define qué
-- pide el cliente (plantas, turnos, domicilio...).
-- =====================================================================

create table if not exists public.agenda_tipos_cliente (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  descripcion text,
  base        text not null check (base in ('industrial', 'tripulacion', 'diplomacia', 'hotel', 'variable')),
  activo      boolean not null default true,
  creado_por  uuid references public.perfiles (id) on delete set null,
  creado_en   timestamptz not null default now()
);
create unique index if not exists agenda_tipos_cliente_nombre_uk on public.agenda_tipos_cliente (lower(nombre));

alter table public.agenda_clientes
  add column if not exists categoria_id uuid references public.agenda_tipos_cliente (id) on delete set null;

alter table public.agenda_tipos_cliente enable row level security;
drop policy if exists "tipos_cliente_admin" on public.agenda_tipos_cliente;
create policy "tipos_cliente_admin" on public.agenda_tipos_cliente
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.agenda_tipos_cliente to authenticated;

notify pgrst, 'reload schema';
