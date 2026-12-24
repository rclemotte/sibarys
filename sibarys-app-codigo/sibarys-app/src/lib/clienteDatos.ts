import type { createClient } from "@/lib/supabase/server";

/** Cuánto tiene cargado un cliente (si tiene algo, no se puede eliminar: se desactiva). */
export async function datosDelCliente(supabase: ReturnType<typeof createClient>, id: string) {
  const contar = async (tabla: string) =>
    (await supabase.from(tabla).select("id", { count: "exact", head: true }).eq("cliente_id", id)).count ?? 0;
  const [viajes, pasajeros, tarifas, tramos] = await Promise.all([
    contar("agenda_viajes"),
    contar("agenda_pasajeros"),
    contar("agenda_tarifas"),
    contar("agenda_tramos"),
  ]);
  return { viajes, pasajeros, tarifas, tramos, total: viajes + pasajeros + tarifas + tramos };
}

