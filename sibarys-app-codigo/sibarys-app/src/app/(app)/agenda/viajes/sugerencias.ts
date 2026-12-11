import { createClient } from "@/lib/supabase/server";
import { LUGARES_FRECUENTES, normalizar } from "@/lib/viajes";
import type { Sugerencias } from "./ViajeForm";

const unicos = (xs: (string | null | undefined)[]) =>
  Array.from(new Set(xs.map((x) => (x || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

/** Listas para autocompletar: clientes, choferes, vehículos, lugares y pasajeros por cliente. */
export async function cargarSugerencias(): Promise<Sugerencias> {
  const supabase = createClient();
  const [{ data: cs }, { data: ps }, { data: vs }, { data: sedes }, { data: pax }, { data: recientes }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre").eq("activo", true),
    supabase.from("perfiles").select("nombre_completo, rol").eq("activo", true),
    supabase.from("vehiculos").select("nombre").eq("activo", true),
    supabase.from("agenda_sedes").select("nombre").eq("activo", true),
    supabase.from("agenda_pasajeros").select("nombre, cliente_id").eq("activo", true).limit(5000),
    supabase
      .from("agenda_viajes")
      .select("empresa, conductor, movil, desde, hasta")
      .order("fecha", { ascending: false })
      .limit(1000),
  ]);
  const r = recientes || [];
  const nombreCliente = new Map((cs || []).map((c) => [c.id, normalizar(c.nombre)]));
  const pasajeros: Record<string, string[]> = {};
  for (const p of pax || []) {
    const k = nombreCliente.get(p.cliente_id);
    if (!k) continue;
    (pasajeros[k] ??= []).push(p.nombre);
  }
  return {
    empresas: unicos([...(cs || []).map((c) => c.nombre), ...r.map((v) => v.empresa)]),
    conductores: unicos([
      ...(ps || []).filter((p) => p.rol === "chofer").map((p) => p.nombre_completo),
      ...r.map((v) => v.conductor),
    ]),
    moviles: unicos([...(vs || []).map((v) => v.nombre), ...r.map((v) => v.movil)]),
    lugares: unicos([...LUGARES_FRECUENTES, ...(sedes || []).map((s) => s.nombre), ...r.flatMap((v) => [v.desde, v.hasta])]),
    pasajeros,
  };
}
