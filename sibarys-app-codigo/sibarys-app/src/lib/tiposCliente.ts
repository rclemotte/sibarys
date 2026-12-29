import type { createClient } from "@/lib/supabase/server";
import { LISTA_TIPOS, type TipoExtra } from "@/lib/agenda";

const ORDEN = LISTA_TIPOS.map((t) => t.valor as string);

/** Tipos de cliente de la oficina (vacío si todavía no se corrió el SQL 09). Primero los de siempre. */
export async function cargarTiposExtra(supabase: ReturnType<typeof createClient>): Promise<TipoExtra[]> {
  const { data, error } = await supabase.from("agenda_tipos_cliente").select("*").order("nombre");
  if (error) return [];
  const lista = (data || []) as TipoExtra[];
  return lista.sort((a, b) =>
    a.sistema && b.sistema
      ? ORDEN.indexOf(a.base) - ORDEN.indexOf(b.base)
      : a.sistema
        ? -1
        : b.sistema
          ? 1
          : a.nombre.localeCompare(b.nombre, "es")
  );
}
