"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual } from "@/lib/permisos";
import { texto } from "@/lib/agenda";
import { buscarChofer, buscarVehiculo, esFecha, leerHora, sumarDias, type VehiculoRef } from "@/lib/viajes";
import { diaSemana, textoRecorrido, turnoDelDia, type Horario, type Parada, type Tramo } from "@/lib/tramos";

export type Estado = { error?: string; success?: string };

async function requireAdmin() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  return { supabase, yo, ok: esAdminRol(yo?.rol) };
}

function errorDb(e: { code?: string; message: string }, repetido = "Ya existe uno con ese nombre."): string {
  if (e.code === "23505") return repetido;
  if (e.code === "42P01" || e.code === "42703" || /does not exist|schema cache/i.test(e.message))
    return "Falta correr la migración de tramos en Supabase (migracion_agenda_03_tramos.sql).";
  return "No se pudo guardar: " + e.message;
}

function revalidar() {
  revalidatePath("/agenda", "layout");
}

function numero(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").replace(/\./g, "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/* -------------------------------- Tramos -------------------------------- */

export async function guardarTramo(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar tramos." };
  const id = texto(f.get("id"));
  const d = {
    cliente_id: texto(f.get("cliente_id")),
    nombre: texto(f.get("nombre")),
    sede_id: texto(f.get("sede_id")),
    descripcion: texto(f.get("descripcion")),
    precio: numero(f.get("precio")),
    moneda: f.get("moneda") === "USD" ? "USD" : "PYG",
  };
  if (!d.cliente_id) return { error: "Elegí el cliente." };
  if (!d.nombre) return { error: "Poné un nombre al tramo. Ej. Tramo 1" };
  if (id) {
    const { error } = await supabase.from("agenda_tramos").update(d).eq("id", id);
    if (error) return { error: errorDb(error, "Ese cliente ya tiene un tramo con ese nombre.") };
    revalidar();
    return { success: "Guardado." };
  }
  const { data, error } = await supabase.from("agenda_tramos").insert(d).select("id").single();
  if (error) return { error: errorDb(error, "Ese cliente ya tiene un tramo con ese nombre.") };
  revalidar();
  redirect(`/agenda/tramos/${data.id}`);
}

export async function alternarTramo(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_tramos").update({ activo: f.get("activo") !== "true" }).eq("id", String(f.get("id")));
  revalidar();
}

export async function eliminarTramo(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_tramos").delete().eq("id", String(f.get("id")));
  revalidar();
  redirect("/agenda/tramos");
}

/* -------------------------------- Paradas ------------------------------- */

export async function guardarParada(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar paradas." };
  const id = texto(f.get("id"));
  const tramo_id = texto(f.get("tramo_id"));
  const minTxt = texto(f.get("minutos"));
  const d = {
    nombre: texto(f.get("nombre")),
    direccion: texto(f.get("direccion")),
    ubicacion: texto(f.get("ubicacion")),
    minutos: minTxt === null ? null : Math.round(Number(minTxt)),
  };
  if (!tramo_id) return { error: "Falta el tramo." };
  if (!d.nombre) return { error: "Poné el nombre de la parada." };
  if (d.minutos !== null && (!Number.isFinite(d.minutos) || d.minutos < 0)) return { error: "Los minutos no son válidos." };
  if (id) {
    const { error } = await supabase.from("agenda_tramo_paradas").update(d).eq("id", id);
    if (error) return { error: errorDb(error) };
  } else {
    const { data: ult } = await supabase
      .from("agenda_tramo_paradas")
      .select("orden")
      .eq("tramo_id", tramo_id)
      .order("orden", { ascending: false })
      .limit(1);
    const orden = (ult?.[0]?.orden ?? 0) + 1;
    const { error } = await supabase.from("agenda_tramo_paradas").insert({ ...d, tramo_id, orden });
    if (error) return { error: errorDb(error) };
  }
  revalidar();
  return { success: id ? "Guardada." : `${d.nombre} agregada.` };
}

export async function moverParada(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const tramo = String(f.get("tramo_id"));
  const dir = f.get("dir") === "arriba" ? -1 : 1;
  const { data } = await supabase.from("agenda_tramo_paradas").select("id, orden").eq("tramo_id", tramo).order("orden");
  const lista = (data || []).map((p, i) => ({ ...p, orden: i + 1 }));
  const i = lista.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  for (let k = 0; k < lista.length; k++) await supabase.from("agenda_tramo_paradas").update({ orden: k + 1 }).eq("id", lista[k].id);
  revalidar();
}

export async function eliminarParada(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_tramo_paradas").delete().eq("id", String(f.get("id")));
  revalidar();
}

/* ------------------------------- Horarios ------------------------------- */

export async function guardarHorario(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar horarios." };
  const id = texto(f.get("id"));
  const tramo_id = texto(f.get("tramo_id"));
  const hora = leerHora(f.get("hora"));
  const dias = f
    .getAll("dias")
    .map(Number)
    .filter((n) => n >= 1 && n <= 7);
  const sentido = f.get("sentido") === "salida" ? "salida" : "entrada";
  const conductor_alt = texto(f.get("conductor_alt"));
  const rotacion = texto(f.get("rotacion_desde"));
  if (!tramo_id) return { error: "Falta el tramo." };
  if (!hora) return { error: "Poné la hora de salida." };
  if (!dias.length) return { error: "Marcá al menos un día." };
  if (conductor_alt && !esFecha(rotacion)) return { error: "Para la rotación, indicá qué día le toca al primer conductor." };
  const d = {
    sentido,
    hora,
    dias,
    conductor: texto(f.get("conductor")),
    movil: texto(f.get("movil")),
    conductor_alt,
    movil_alt: conductor_alt ? texto(f.get("movil_alt")) : null,
    rotacion_desde: conductor_alt ? rotacion : null,
    pasajeros: texto(f.get("pasajeros")) ?? "FUNCIONARIOS",
    notas: texto(f.get("notas")),
  };
  const { error } = id
    ? await supabase.from("agenda_horarios").update(d).eq("id", id)
    : await supabase.from("agenda_horarios").insert({ ...d, tramo_id });
  if (error) return { error: errorDb(error) };
  revalidar();
  return { success: id ? "Horario guardado." : "Horario agregado." };
}

export async function alternarHorario(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_horarios").update({ activo: f.get("activo") !== "true" }).eq("id", String(f.get("id")));
  revalidar();
}

export async function eliminarHorario(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_horarios").delete().eq("id", String(f.get("id")));
  revalidar();
}

/* --------------------------- Generar los viajes --------------------------- */

/**
 * Crea los viajes de los tramos entre dos fechas, según los días de cada horario.
 * Si el viaje de ese horario y ese día ya existe, no lo repite.
 */
export async function generarViajes(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede generar viajes." };
  const desde = String(f.get("desde") || "");
  const hasta = String(f.get("hasta") || desde);
  const soloTramo = texto(f.get("tramo_id"));
  if (!esFecha(desde) || !esFecha(hasta)) return { error: "Elegí las fechas." };
  if (hasta < desde) return { error: "La fecha final es anterior a la inicial." };
  const fechas: string[] = [];
  for (let d = desde; d <= hasta && fechas.length < 32; d = sumarDias(d, 1)) fechas.push(d);
  if (fechas.length > 31) return { error: "Elegí como máximo 31 días." };

  let qt = supabase.from("agenda_tramos").select("*").eq("activo", true);
  if (soloTramo) qt = qt.eq("id", soloTramo);
  const { data: ts, error } = await qt;
  if (error) return { error: errorDb(error) };
  const tramos = (ts || []) as Tramo[];
  if (!tramos.length) return { error: "No hay tramos activos." };
  const ids = tramos.map((t) => t.id);

  const [{ data: hs }, { data: ps }, { data: cs }, { data: ss }, { data: chs }, { data: vs }] = await Promise.all([
    supabase.from("agenda_horarios").select("*").eq("activo", true).in("tramo_id", ids),
    supabase.from("agenda_tramo_paradas").select("*").in("tramo_id", ids).order("orden"),
    supabase.from("agenda_clientes").select("id, nombre"),
    supabase.from("agenda_sedes").select("id, nombre"),
    supabase.from("perfiles").select("id, nombre_completo").eq("activo", true),
    supabase.from("vehiculos").select("id, nombre, patente, modelo"),
  ]);
  const horarios = (hs || []) as Horario[];
  if (!horarios.length) return { error: "Los tramos no tienen horarios cargados." };
  const paradas = (ps || []) as Parada[];
  const cliente = new Map((cs || []).map((c) => [c.id, c.nombre as string]));
  const sede = new Map((ss || []).map((s) => [s.id, s.nombre as string]));
  const choferes = (chs || []).map((p) => ({ id: p.id, nombre: p.nombre_completo || "" }));
  const vehiculos = (vs || []) as VehiculoRef[];

  // Viajes de tramos ya generados en esas fechas
  const ya = new Set<string>();
  for (let i = 0; ; i += 1000) {
    const { data } = await supabase
      .from("agenda_viajes")
      .select("import_clave")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .not("horario_id", "is", null)
      .order("id")
      .range(i, i + 999);
    for (const r of data || []) if (r.import_clave) ya.add(r.import_clave);
    if (!data || data.length < 1000) break;
  }

  const nuevos: Record<string, unknown>[] = [];
  for (const fecha of fechas) {
    const dia = diaSemana(fecha);
    for (const h of horarios) {
      if (!h.dias.includes(dia)) continue;
      const clave = `horario:${h.id}:${fecha}`;
      if (ya.has(clave)) continue;
      const t = tramos.find((x) => x.id === h.tramo_id)!;
      const pts = paradas.filter((p) => p.tramo_id === t.id);
      const planta = (t.sede_id && sede.get(t.sede_id)) || `PLANTA ${cliente.get(t.cliente_id) ?? ""}`.trim();
      const lugarParadas = pts.length === 1 ? pts[0].nombre : `PARADAS ${t.nombre}`.toUpperCase();
      const { conductor, movil } = turnoDelDia(h, fecha);
      const recorrido = textoRecorrido(h, pts);
      nuevos.push({
        fecha,
        hora: h.hora,
        cliente_id: t.cliente_id,
        empresa: cliente.get(t.cliente_id) ?? null,
        conductor,
        chofer_id: buscarChofer(conductor, choferes),
        movil,
        vehiculo_id: buscarVehiculo(movil, vehiculos),
        pasajeros: h.pasajeros || "FUNCIONARIOS",
        desde: h.sentido === "entrada" ? lugarParadas : planta,
        hasta: h.sentido === "entrada" ? planta : lugarParadas,
        notas: [`${t.nombre}${recorrido ? `: ${recorrido}` : ""}`, h.notas].filter(Boolean).join(" · "),
        estado: conductor || movil ? "asignado" : "pendiente",
        tramo_id: t.id,
        horario_id: h.id,
        import_clave: clave,
        creado_por: yo?.id ?? null,
      });
    }
  }
  if (!nuevos.length) return { success: "No hay viajes nuevos para generar: ya estaban todos." };
  for (let i = 0; i < nuevos.length; i += 500) {
    const { error: e } = await supabase.from("agenda_viajes").insert(nuevos.slice(i, i + 500));
    if (e) return { error: errorDb(e) };
  }
  revalidar();
  return { success: `${nuevos.length} viajes generados.` };
}
