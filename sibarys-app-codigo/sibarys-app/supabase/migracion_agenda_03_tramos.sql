-- =====================================================================
-- MIGRACIÓN: Sibarys Agenda — tramos, paradas y horarios
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Requiere: migracion_agenda_02_viajes.sql
--
-- Tramo: recorrido fijo de un cliente (ej. PARGLASS Tramo 1) con sus paradas.
-- Horario: a qué hora sale ese tramo, en qué sentido (entrada a planta o
-- salida de planta), qué días, y con qué conductor y móvil (con rotación
-- opcional entre dos conductores, día por medio).
-- Con los horarios se generan solos los viajes de cada día.
-- =====================================================================

create table if not exists public.agenda_tramos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.agenda_clientes (id) on delete cascade,
  nombre      text not null,
  sede_id     uuid references public.agenda_sedes (id) on delete set null, -- planta
  descripcion text,
  precio      numeric(14, 2) check (precio is null or precio >= 0),        -- por viaje
  moneda      text not null default 'PYG' check (moneda in ('USD', 'PYG')),
  activo      boolean not null default true,
  creado_en   timestamptz not null default now()
);
create unique index if not exists agenda_tramos_nombre_uk on public.agenda_tramos (cliente_id, lower(nombre));

create table if not exists public.agenda_tramo_paradas (
  id         uuid primary key default gen_random_uuid(),
  tramo_id   uuid not null references public.agenda_tramos (id) on delete cascade,
  orden      int not null default 0,
  nombre     text not null,
  direccion  text,
  ubicacion  text,   -- link de Google Maps o "lat, lng"
  minutos    int check (minutos is null or minutos >= 0), -- minutos después de la salida
  creado_en  timestamptz not null default now()
);
create index if not exists agenda_tramo_paradas_tramo_idx on public.agenda_tramo_paradas (tramo_id, orden);

create table if not exists public.agenda_horarios (
  id             uuid primary key default gen_random_uuid(),
  tramo_id       uuid not null references public.agenda_tramos (id) on delete cascade,
  sentido        text not null check (sentido in ('entrada', 'salida')),
  hora           time not null,
  dias           int[] not null default '{1,2,3,4,5,6,7}', -- 1 = lunes ... 7 = domingo
  conductor      text,
  movil          text,
  conductor_alt  text,  -- rotación: día por medio con el otro conductor
  movil_alt      text,
  rotacion_desde date,  -- día en que le toca al primero
  pasajeros      text default 'FUNCIONARIOS',
  notas          text,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now()
);
create index if not exists agenda_horarios_tramo_idx on public.agenda_horarios (tramo_id);

-- Parada de cada pasajero (clientes industriales)
alter table public.agenda_pasajeros
  add column if not exists parada_id uuid references public.agenda_tramo_paradas (id) on delete set null;

-- De qué tramo y horario salió cada viaje generado
alter table public.agenda_viajes
  add column if not exists tramo_id uuid references public.agenda_tramos (id) on delete set null,
  add column if not exists horario_id uuid references public.agenda_horarios (id) on delete set null;

-- Seguridad: solo administración
alter table public.agenda_tramos        enable row level security;
alter table public.agenda_tramo_paradas enable row level security;
alter table public.agenda_horarios      enable row level security;

drop policy if exists agenda_tramos_admin on public.agenda_tramos;
create policy agenda_tramos_admin on public.agenda_tramos
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_tramo_paradas_admin on public.agenda_tramo_paradas;
create policy agenda_tramo_paradas_admin on public.agenda_tramo_paradas
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_horarios_admin on public.agenda_horarios;
create policy agenda_horarios_admin on public.agenda_horarios
  for all using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.agenda_tramos        to authenticated;
grant select, insert, update, delete on public.agenda_tramo_paradas to authenticated;
grant select, insert, update, delete on public.agenda_horarios      to authenticated;

notify pgrst, 'reload schema';
