-- =====================================================================
-- MIGRACIÓN: Sibarys Agenda — lugares fijos, pasajeros de cada traslado,
-- teléfono de los conductores y quién cambió cada traslado
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Requiere: migracion_agenda_03_tramos.sql
-- =====================================================================

-- Lugares fijos (Aeropuerto, Sheraton, Planta Parglass…): se escriben una sola vez
create table if not exists public.agenda_lugares (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  direccion  text,
  ubicacion  text,   -- link de Google Maps
  activo     boolean not null default true,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en  timestamptz not null default now()
);
create unique index if not exists agenda_lugares_nombre_uk on public.agenda_lugares (lower(nombre));

-- Desde / hasta del traslado: un lugar fijo, o DOMICILIO (la casa del pasajero)
alter table public.agenda_viajes
  add column if not exists desde_lugar_id uuid references public.agenda_lugares (id) on delete set null,
  add column if not exists hasta_lugar_id uuid references public.agenda_lugares (id) on delete set null,
  add column if not exists actualizado_por uuid references public.perfiles (id) on delete set null;

-- Pasajeros de cada traslado, elegidos de la lista del cliente
create table if not exists public.agenda_viaje_pasajeros (
  viaje_id    uuid not null references public.agenda_viajes (id) on delete cascade,
  pasajero_id uuid not null references public.agenda_pasajeros (id) on delete cascade,
  orden       int not null default 0,
  primary key (viaje_id, pasajero_id)
);
create index if not exists agenda_viaje_pasajeros_pax_idx on public.agenda_viaje_pasajeros (pasajero_id);

-- Teléfono del conductor (para abrir su WhatsApp desde la agenda)
alter table public.perfiles add column if not exists telefono text;

-- Seguridad
alter table public.agenda_lugares         enable row level security;
alter table public.agenda_viaje_pasajeros enable row level security;

drop policy if exists agenda_lugares_admin on public.agenda_lugares;
create policy agenda_lugares_admin on public.agenda_lugares
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_viaje_pasajeros_admin on public.agenda_viaje_pasajeros;
create policy agenda_viaje_pasajeros_admin on public.agenda_viaje_pasajeros
  for all using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.agenda_lugares         to authenticated;
grant select, insert, update, delete on public.agenda_viaje_pasajeros to authenticated;

notify pgrst, 'reload schema';
