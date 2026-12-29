-- =====================================================================
-- MIGRACIÓN AGENDA 11: tipo de servicio del traslado (tramo fijo / variable)
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Los traslados generados desde tramos se toman como "fijo" y el resto
-- como "variable", salvo que se elija otra cosa al cargarlo.
-- =====================================================================

alter table public.agenda_viajes add column if not exists servicio text;
alter table public.agenda_viajes drop constraint if exists agenda_viajes_servicio_check;
alter table public.agenda_viajes add constraint agenda_viajes_servicio_check check (servicio in ('fijo', 'variable'));

notify pgrst, 'reload schema';
