-- =====================================================================
-- MIGRACIÓN AGENDA 10: los tipos de siempre también se editan desde la app
-- Correr en: Supabase -> SQL Editor -> New query -> Run
-- (Adicional; no borra nada. Se puede correr más de una vez.)
-- Requiere haber corrido la 09.
--
-- Crea los 5 tipos de siempre como tipos editables y les asigna a los
-- clientes que no tenían uno elegido. Desde ahí la oficina los puede
-- renombrar, describir, cambiar cómo funcionan o desactivar.
-- =====================================================================

alter table public.agenda_tipos_cliente add column if not exists sistema boolean not null default false;

insert into public.agenda_tipos_cliente (nombre, descripcion, base, sistema)
select v.nombre, v.descripcion, v.base, true
from (values
  ('Industrial',           'Personal de planta. Se lo busca en las paradas del tramo, según su turno.', 'industrial'),
  ('Tripulaciones',        'Tripulaciones aéreas y fluviales. Se las busca en su casa.',                'tripulacion'),
  ('Diplomacia y eventos', 'Embajadas, comitivas y eventos. Se los busca donde digan y se los lleva donde quieran.', 'diplomacia'),
  ('Hotel',                'Huéspedes de hotel. Se los busca en el hotel y se los lleva donde quieran.', 'hotel'),
  ('Variable',             'Clientes ocasionales o poco frecuentes. Se los busca donde digan y se los lleva donde quieran.', 'variable')
) as v(nombre, descripcion, base)
where not exists (select 1 from public.agenda_tipos_cliente t where t.sistema and t.base = v.base);

-- Clientes sin tipo elegido -> el tipo editable de su base
update public.agenda_clientes c
   set categoria_id = t.id
  from public.agenda_tipos_cliente t
 where c.categoria_id is null and t.sistema and t.base = c.tipo;

notify pgrst, 'reload schema';
