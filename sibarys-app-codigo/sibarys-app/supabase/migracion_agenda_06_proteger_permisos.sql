-- =====================================================================
-- MIGRACIÓN AGENDA 06: proteger los permisos nuevos
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
--
-- Solo un súper admin puede cambiar roles (incluido dar súper admin)
-- y permisos, ahora también los de Agenda (clientes y anular traslados).
-- Requiere haber corrido migracion_agenda_05_permisos.sql.
-- =====================================================================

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
  then
    raise exception 'Solo el súper admin puede cambiar roles y permisos.';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
