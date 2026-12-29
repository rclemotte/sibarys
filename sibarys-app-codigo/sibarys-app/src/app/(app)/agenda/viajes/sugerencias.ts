import { createClient } from "@/lib/supabase/server";
import { LUGARES_FRECUENTES } from "@/lib/viajes";
import { perfilActual, tienePermiso } from "@/lib/permisos";
import { opcionesTipo, type OpcionTipo } from "@/lib/agenda";
import { cargarTiposExtra } from "@/lib/tiposCliente";

export type DatosForm = {
  clientes: { id: string; nombre: string; tipo: string }[];
  pasajeros: { id: string; cliente_id: string; nombre: string; detalle: string | null }[];
  lugares: { id: string; nombre: string; detalle: string | null }[];
  choferes: { id: string; nombre: string; detalle: string | null }[];
  vehiculos: { id: string; nombre: string; detalle: string | null }[];
  combustibles: { id: string; nombre: string }[];
  tipos: OpcionTipo[];
  /** Qué puede dar de alta quien carga el traslado */
  puede: { clientes: boolean; conductores: boolean; vehiculos: boolean };
};

/** Listas fijas para cargar un traslado: clientes, pasajeros, lugares, conductores y móviles. */
export async function cargarDatosForm(): Promise<DatosForm> {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  const [{ data: cs }, { data: px }, { data: ls }, { data: ps }, { data: vs }, { data: tc }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre, tipo").eq("activo", true).order("nombre"),
    supabase.from("agenda_pasajeros").select("id, cliente_id, nombre, direccion").eq("activo", true).order("nombre").limit(10000),
    supabase.from("agenda_lugares").select("id, nombre, direccion").eq("activo", true).order("nombre"),
    supabase.from("perfiles").select("id, nombre_completo, rol, telefono").eq("activo", true).eq("rol", "chofer").order("nombre_completo"),
    supabase.from("vehiculos").select("id, nombre, patente").eq("activo", true).order("nombre"),
    supabase.from("tipos_combustible").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  return {
    clientes: (cs || []).map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo })),
    pasajeros: (px || []).map((p) => ({ id: p.id, cliente_id: p.cliente_id, nombre: p.nombre, detalle: p.direccion })),
    lugares: (ls || []).map((l) => ({ id: l.id, nombre: l.nombre, detalle: l.direccion })),
    choferes: (ps || []).map((p) => ({ id: p.id, nombre: p.nombre_completo || "(sin nombre)", detalle: p.telefono ? `Tel. ${p.telefono}` : null })),
    vehiculos: (vs || []).map((v) => ({ id: v.id, nombre: v.nombre, detalle: v.patente })),
    combustibles: (tc || []).map((t) => ({ id: t.id, nombre: t.nombre })),
    tipos: opcionesTipo(await cargarTiposExtra(supabase)),
    puede: {
      clientes: tienePermiso(yo, "puede_gestionar_clientes"),
      conductores: tienePermiso(yo, "puede_gestionar_usuarios"),
      vehiculos: tienePermiso(yo, "puede_editar_vehiculos"),
    },
  };
}

// Compatibilidad: lugares frecuentes usados antes en sugerencias
export const _LUGARES = LUGARES_FRECUENTES;

/** Nombres de conductores y móviles (para tramos y horarios). */
export async function cargarSugerencias(): Promise<{ conductores: string[]; moviles: string[] }> {
  const d = await cargarDatosForm();
  return { conductores: d.choferes.map((c) => c.nombre), moviles: d.vehiculos.map((v) => v.nombre) };
}
