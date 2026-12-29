import type { createClient } from "@/lib/supabase/server";
import type { TipoExtra } from "@/lib/agenda";

/** Tipos de cliente creados por la oficina (vacío si todavía no se corrió el SQL 09). */
export async function cargarTiposExtra(supabase: ReturnType<typeof createClient>): Promise<TipoExtra[]> {
  const { data, error } = await supabase
    .from("agenda_tipos_cliente")
    .select("id, nombre, descripcion, base, activo")
    .order("nombre");
  if (error) return [];
  return (data || []) as TipoExtra[];
}
