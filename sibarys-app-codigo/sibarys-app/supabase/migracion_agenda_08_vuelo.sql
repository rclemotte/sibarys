-- =====================================================================
-- MIGRACIÓN AGENDA 08: número de vuelo en cada traslado
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- =====================================================================

alter table public.agenda_viajes add column if not exists vuelo text;

notify pgrst, 'reload schema';
