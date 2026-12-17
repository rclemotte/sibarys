-- =====================================================================
-- MIGRACIÓN AGENDA 05: permisos de clientes y de anular traslados
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
--
-- Los coordinadores (rol admin) arrancan SIN estos dos permisos.
-- El súper admin se los da a quien quiera desde Conductores y usuarios.
-- =====================================================================

alter table public.perfiles add column if not exists puede_gestionar_clientes boolean not null default false;
alter table public.perfiles add column if not exists puede_anular_traslados   boolean not null default false;

notify pgrst, 'reload schema';
