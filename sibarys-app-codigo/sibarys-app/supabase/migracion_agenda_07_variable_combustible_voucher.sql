-- =====================================================================
-- MIGRACIÓN AGENDA 07: tipo de cliente Variable, permiso de Combustible
--                      y número de voucher de cada traslado
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Requiere haber corrido la 05 y la 06.
-- =====================================================================

-- 1) Tipo de cliente "variable" (ocasionales)
alter table public.agenda_clientes drop constraint if exists agenda_clientes_tipo_check;
alter table public.agenda_clientes
  add constraint agenda_clientes_tipo_check
  check (tipo in ('industrial', 'tripulacion', 'diplomacia', 'hotel', 'variable'));

-- 2) Permiso de Combustible: los coordinadores que ya existen lo conservan;
--    los que se creen de ahora en más arrancan SIN acceso.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'perfiles' and column_name = 'puede_ver_combustible') then
    alter table public.perfiles add column puede_ver_combustible boolean not null default false;
    update public.perfiles set puede_ver_combustible = true where rol in ('admin', 'superadmin');
  end if;
end $$;

-- Solo el súper admin puede cambiar roles y permisos (ahora incluye Combustible)
create or replace function public.proteger_rol_y_permisos()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.es_superadmin() then
    return new;
  end if;
  if new.rol is distinct from old.rol
     or new.puede_editar_vehiculos   is distinct from old.puede_editar_vehiculos
     or new.puede_corregir_km        is distinct from old.puede_corregir_km
     or new.puede_gestionar_usuarios is distinct from old.puede_gestionar_usuarios
     or new.puede_editar_catalogos   is distinct from old.puede_editar_catalogos
     or new.puede_gestionar_clientes is distinct from old.puede_gestionar_clientes
     or new.puede_anular_traslados   is distinct from old.puede_anular_traslados
     or new.puede_ver_combustible    is distinct from old.puede_ver_combustible
  then
    raise exception 'Solo el súper admin puede cambiar roles y permisos.';
  end if;
  return new;
end;
$$;

-- 3) Número de voucher: cada traslado tiene el suyo desde que se agenda
create sequence if not exists public.agenda_voucher_seq;
alter table public.agenda_viajes
  add column if not exists voucher_nro bigint default nextval('public.agenda_voucher_seq');
create unique index if not exists agenda_viajes_voucher_uk on public.agenda_viajes (voucher_nro);
grant usage, select on sequence public.agenda_voucher_seq to authenticated;

notify pgrst, 'reload schema';
