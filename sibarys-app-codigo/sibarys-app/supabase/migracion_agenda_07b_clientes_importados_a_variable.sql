-- =====================================================================
-- OPCIONAL (07b): pasar a "Variable" los clientes importados de la planilla
-- que no tienen nada propio cargado (ni plantas, ni pasajeros, ni tramos,
-- ni tarifas). Los que ya tienen datos se dejan como están.
-- Correr DESPUÉS de la 07. Se puede revisar antes con el SELECT de abajo.
-- =====================================================================

-- Para ver cuáles cambiarían (opcional):
-- select nombre, tipo from public.agenda_clientes c
--  where tipo <> 'variable'
--    and not exists (select 1 from public.agenda_sedes s where s.cliente_id = c.id)
--    and not exists (select 1 from public.agenda_pasajeros p where p.cliente_id = c.id)
--    and not exists (select 1 from public.agenda_tramos t where t.cliente_id = c.id)
--    and not exists (select 1 from public.agenda_tarifas r where r.cliente_id = c.id)
--  order by nombre;

update public.agenda_clientes c set tipo = 'variable'
 where tipo <> 'variable'
   and not exists (select 1 from public.agenda_sedes s where s.cliente_id = c.id)
   and not exists (select 1 from public.agenda_pasajeros p where p.cliente_id = c.id)
   and not exists (select 1 from public.agenda_tramos t where t.cliente_id = c.id)
   and not exists (select 1 from public.agenda_tarifas r where r.cliente_id = c.id);
