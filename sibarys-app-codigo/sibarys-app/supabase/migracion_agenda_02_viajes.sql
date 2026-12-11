-- =====================================================================
-- MIGRACIÓN: Sibarys Agenda — viajes, asignación, estados y tarifario
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Requiere: migracion_agenda_01_clientes.sql
-- =====================================================================

-- ------------------------------ Viajes ------------------------------
-- Mismas columnas que la planilla "SIBARYS AGENDA": hora, empresa,
-- conductor, móvil, pasajero, desde, hasta, espera y otros datos.
-- Empresa, conductor y móvil se guardan como texto (lo que se escribió)
-- y, cuando se reconocen, también vinculados al cliente, chofer y vehículo.
create table if not exists public.agenda_viajes (
  id            uuid primary key default gen_random_uuid(),
  fecha         date not null,
  hora          time,
  cliente_id    uuid references public.agenda_clientes (id) on delete set null,
  empresa       text,
  chofer_id     uuid references public.perfiles (id) on delete set null,
  conductor     text,
  vehiculo_id   uuid references public.vehiculos (id) on delete set null,
  movil         text,
  pasajeros     text,
  desde         text,
  hasta         text,
  espera        text,
  notas         text,
  estado        text not null default 'pendiente'
                check (estado in ('pendiente', 'asignado', 'en_curso', 'finalizado', 'cancelado')),
  import_clave  text,          -- evita duplicar filas al importar la planilla
  creado_por    uuid references public.perfiles (id) on delete set null,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists agenda_viajes_fecha_idx on public.agenda_viajes (fecha, hora);
create index if not exists agenda_viajes_chofer_idx on public.agenda_viajes (chofer_id, fecha);
create index if not exists agenda_viajes_vehiculo_idx on public.agenda_viajes (vehiculo_id, fecha);
create index if not exists agenda_viajes_cliente_idx on public.agenda_viajes (cliente_id, fecha);
create unique index if not exists agenda_viajes_import_uk
  on public.agenda_viajes (import_clave) where import_clave is not null;

-- Historial de cambios de estado y asignación de cada viaje
create table if not exists public.agenda_viaje_eventos (
  id        uuid primary key default gen_random_uuid(),
  viaje_id  uuid not null references public.agenda_viajes (id) on delete cascade,
  detalle   text not null,
  por       uuid references public.perfiles (id) on delete set null,
  en        timestamptz not null default now()
);
create index if not exists agenda_viaje_eventos_viaje_idx on public.agenda_viaje_eventos (viaje_id, en);

-- Cómo se escribe cada empresa en la planilla -> a qué cliente corresponde
-- (ej. "AE ARG", "AER ARG" y "A. ARG." son el mismo cliente)
create table if not exists public.agenda_empresa_alias (
  texto      text primary key,   -- en mayúsculas, sin espacios de más
  cliente_id uuid not null references public.agenda_clientes (id) on delete cascade
);

-- ----------------------------- Tarifario -----------------------------
-- Precio por origen/destino (o servicio) y categoría de vehículo.
-- cliente_id vacío = tarifa general.
create table if not exists public.agenda_tarifas (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid references public.agenda_clientes (id) on delete cascade,
  origen      text,
  destino     text not null,     -- destino o descripción del servicio
  categoria   text not null check (categoria in ('auto', 'van', 'minibus', 'bus')),
  precio      numeric(14, 2) not null check (precio >= 0),
  moneda      text not null default 'USD' check (moneda in ('USD', 'PYG')),
  notas       text,
  activo      boolean not null default true,
  creado_en   timestamptz not null default now()
);
create index if not exists agenda_tarifas_cliente_idx on public.agenda_tarifas (cliente_id);
create unique index if not exists agenda_tarifas_uk
  on public.agenda_tarifas (coalesce(cliente_id, '00000000-0000-0000-0000-000000000000'::uuid),
                            lower(coalesce(origen, '')), lower(destino), categoria);

-- ----------------------------- Seguridad -----------------------------
alter table public.agenda_viajes         enable row level security;
alter table public.agenda_viaje_eventos  enable row level security;
alter table public.agenda_empresa_alias  enable row level security;
alter table public.agenda_tarifas        enable row level security;

drop policy if exists agenda_viajes_admin on public.agenda_viajes;
create policy agenda_viajes_admin on public.agenda_viajes
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_viaje_eventos_admin on public.agenda_viaje_eventos;
create policy agenda_viaje_eventos_admin on public.agenda_viaje_eventos
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_empresa_alias_admin on public.agenda_empresa_alias;
create policy agenda_empresa_alias_admin on public.agenda_empresa_alias
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists agenda_tarifas_admin on public.agenda_tarifas;
create policy agenda_tarifas_admin on public.agenda_tarifas
  for all using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.agenda_viajes        to authenticated;
grant select, insert, update, delete on public.agenda_viaje_eventos to authenticated;
grant select, insert, update, delete on public.agenda_empresa_alias to authenticated;
grant select, insert, update, delete on public.agenda_tarifas       to authenticated;

-- Que la app vea los cambios de inmediato
notify pgrst, 'reload schema';
