-- =====================================================================
-- MIGRACIÓN: Sibarys Agenda — clientes, sedes y pasajeros
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
--
-- Tipos de cliente y dónde se busca al pasajero:
--   industrial  -> en las paradas del tramo (planta + turno)
--   tripulacion -> en su casa (dirección + ubicación)
--   diplomacia  -> donde digan (origen y destino en cada viaje)
--   hotel       -> en el hotel (el hotel es una sede del cliente)
-- =====================================================================

create table if not exists public.agenda_clientes (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  tipo         text not null check (tipo in ('industrial', 'tripulacion', 'diplomacia', 'hotel')),
  razon_social text,
  ruc          text,
  contacto     text,
  telefono     text,
  email        text,
  notas        text,
  activo       boolean not null default true,
  creado_en    timestamptz not null default now()
);
create unique index if not exists agenda_clientes_nombre_uk
  on public.agenda_clientes (lower(nombre));

-- Plantas, sedes u hoteles de cada cliente
create table if not exists public.agenda_sedes (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.agenda_clientes (id) on delete cascade,
  nombre     text not null,
  direccion  text,
  ciudad     text,
  ubicacion  text, -- link de Google Maps o "lat, lng"
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
create unique index if not exists agenda_sedes_nombre_uk
  on public.agenda_sedes (cliente_id, lower(nombre));

create table if not exists public.agenda_pasajeros (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.agenda_clientes (id) on delete cascade,
  sede_id    uuid references public.agenda_sedes (id) on delete set null,
  nombre     text not null,
  cedula     text,
  telefono   text,
  turno      text,
  direccion  text,
  ubicacion  text, -- link de Google Maps o "lat, lng"
  notas      text,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
create unique index if not exists agenda_pasajeros_cedula_uk
  on public.agenda_pasajeros (cliente_id, cedula) where cedula is not null;
create index if not exists agenda_pasajeros_cliente_idx
  on public.agenda_pasajeros (cliente_id);

-- Seguridad: solo administración
alter table public.agenda_clientes  enable row level security;
alter table public.agenda_sedes     enable row level security;
alter table public.agenda_pasajeros enable row level security;

drop policy if exists agenda_clientes_admin on public.agenda_clientes;
create policy agenda_clientes_admin on public.agenda_clientes
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_sedes_admin on public.agenda_sedes;
create policy agenda_sedes_admin on public.agenda_sedes
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_pasajeros_admin on public.agenda_pasajeros;
create policy agenda_pasajeros_admin on public.agenda_pasajeros
  for all using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.agenda_clientes  to authenticated;
grant select, insert, update, delete on public.agenda_sedes     to authenticated;
grant select, insert, update, delete on public.agenda_pasajeros to authenticated;

-- Que la app vea los cambios de inmediato
notify pgrst, 'reload schema';
