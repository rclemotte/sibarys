"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual } from "@/lib/permisos";
import { esTipoCliente, texto } from "@/lib/agenda";
import {
  ESTADOS,
  buscarChofer,
  buscarVehiculo,
  esEstado,
  esFecha,
  hoyPy,
  leerHora,
  normalizar,
  type ChoferRef,
  type EstadoViaje,
  type FilaPlanilla,
  type VehiculoRef,
} from "@/lib/viajes";

export type Estado = { error?: string; success?: string };

async function requireAdmin() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  return { supabase, yo, ok: esAdminRol(yo?.rol) };
}

function errorDb(e: { code?: string; message: string }): string {
  if (e.code === "42P01" || /does not exist|schema cache/i.test(e.message))
    return "Falta correr la migración de viajes en Supabase (migracion_agenda_02_viajes.sql).";
  return "No se pudo guardar: " + e.message;
}

function revalidar() {
  revalidatePath("/agenda", "layout");
}

type Supa = ReturnType<typeof createClient>;

async function registrar(supabase: Supa, viajeId: string, detalle: string[], por?: string) {
  if (detalle.length === 0) return;
  await supabase.from("agenda_viaje_eventos").insert(detalle.map((d) => ({ viaje_id: viajeId, detalle: d, por: por ?? null })));
}

/** Si tiene chofer o móvil pasa a "Asignado"; si se los sacan, vuelve a "Sin asignar". */
function estadoSegunAsignacion(estado: EstadoViaje, asignado: boolean): EstadoViaje {
  if (estado === "pendiente" && asignado) return "asignado";
  if (estado === "asignado" && !asignado) return "pendiente";
  return estado;
}

/* --------------------------------- Viaje --------------------------------- */

export async function guardarViaje(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar viajes." };

  const id = texto(f.get("id"));
  const fecha = String(f.get("fecha") || "");
  if (!esFecha(fecha)) return { error: "Elegí la fecha del viaje." };
  const horaTxt = texto(f.get("hora"));
  const hora = horaTxt ? leerHora(horaTxt) : null;
  if (horaTxt && !hora) return { error: "La hora no es válida. Ej. 06:10" };

  // Empresa, conductor y móvil se escriben (con sugerencias); si coinciden con
  // un cliente, chofer o vehículo cargado, quedan vinculados.
  const empresa = texto(f.get("empresa"));
  const conductor = texto(f.get("conductor"));
  const movil = texto(f.get("movil"));
  const [{ data: cs }, { data: al }, { data: ps }, { data: vs }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre"),
    supabase.from("agenda_empresa_alias").select("texto, cliente_id"),
    supabase.from("perfiles").select("id, nombre_completo").eq("activo", true),
    supabase.from("vehiculos").select("id, nombre, patente, modelo"),
  ]);
  const clientes = new Map<string, string>();
  for (const c of cs || []) clientes.set(normalizar(c.nombre), c.id);
  for (const a of al || []) clientes.set(normalizar(a.texto), a.cliente_id);
  const cliente_id = empresa ? clientes.get(normalizar(empresa)) ?? null : null;
  const chofer_id = buscarChofer(conductor, (ps || []).map((p) => ({ id: p.id, nombre: p.nombre_completo || "" })));
  const vehiculo_id = buscarVehiculo(movil, (vs || []) as VehiculoRef[]);

  const estadoForm = String(f.get("estado") || "pendiente");
  const estado = estadoSegunAsignacion(esEstado(estadoForm) ? estadoForm : "pendiente", Boolean(conductor || movil));

  const d = {
    fecha,
    hora,
    cliente_id,
    empresa,
    chofer_id,
    conductor,
    vehiculo_id,
    movil,
    pasajeros: texto(f.get("pasajeros")),
    desde: texto(f.get("desde")),
    hasta: texto(f.get("hasta")),
    espera: texto(f.get("espera")),
    notas: texto(f.get("notas")),
    estado,
    actualizado_en: new Date().toISOString(),
  };
  if (!d.empresa && !d.pasajeros) return { error: "Indicá al menos la empresa o el pasajero." };

  if (id) {
    const { data: antes } = await supabase.from("agenda_viajes").select("*").eq("id", id).maybeSingle();
    const { error } = await supabase.from("agenda_viajes").update(d).eq("id", id);
    if (error) return { error: errorDb(error) };
    const cambios: string[] = [];
    if (antes) {
      if ((antes.conductor ?? null) !== d.conductor) cambios.push(`Conductor: ${d.conductor ?? "sin asignar"}`);
      if ((antes.movil ?? null) !== d.movil) cambios.push(`Móvil: ${d.movil ?? "sin asignar"}`);
      if (antes.estado !== d.estado) cambios.push(`Estado: ${ESTADOS[d.estado].nombre}`);
      if (antes.fecha !== d.fecha || (antes.hora ?? "").slice(0, 5) !== (d.hora ?? "")) cambios.push("Cambió fecha u hora");
    }
    await registrar(supabase, id, cambios, yo?.id);
    revalidar();
    redirect(`/agenda/viajes?fecha=${fecha}`);
  }

  const { data, error } = await supabase
    .from("agenda_viajes")
    .insert({ ...d, creado_por: yo?.id ?? null })
    .select("id")
    .single();
  if (error) return { error: errorDb(error) };
  await registrar(supabase, data.id, ["Viaje creado"], yo?.id);
  revalidar();
  if (f.get("seguir") === "1") {
    const q = new URLSearchParams({ fecha, ok: "1" });
    if (empresa) q.set("empresa", empresa);
    redirect(`/agenda/viajes/nuevo?${q}`);
  }
  redirect(`/agenda/viajes?fecha=${fecha}`);
}

export async function cambiarEstado(f: FormData) {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const estado = String(f.get("estado"));
  if (!esEstado(estado)) return;
  const { error } = await supabase
    .from("agenda_viajes")
    .update({ estado, actualizado_en: new Date().toISOString() })
    .eq("id", id);
  if (!error) await registrar(supabase, id, [`Estado: ${ESTADOS[estado].nombre}`], yo?.id);
  revalidar();
}

export async function eliminarViaje(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const fecha = String(f.get("fecha") || "");
  await supabase.from("agenda_viajes").delete().eq("id", id);
  revalidar();
  redirect(`/agenda/viajes${esFecha(fecha) ? `?fecha=${fecha}` : ""}`);
}

/** Copia los viajes de un día a otro (sin los cancelados), para servicios que se repiten. */
export async function copiarDia(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede copiar viajes." };
  const desde = String(f.get("desde") || "");
  const hasta = String(f.get("hasta") || "");
  if (!esFecha(desde) || !esFecha(hasta)) return { error: "Elegí el día al que querés copiar." };
  if (desde === hasta) return { error: "Elegí un día distinto." };
  const { data, error } = await supabase.from("agenda_viajes").select("*").eq("fecha", desde).neq("estado", "cancelado");
  if (error) return { error: errorDb(error) };
  if (!data?.length) return { error: "Ese día no tiene viajes para copiar." };
  const nuevos = data.map((v) => ({
    fecha: hasta,
    hora: v.hora,
    cliente_id: v.cliente_id,
    empresa: v.empresa,
    chofer_id: v.chofer_id,
    conductor: v.conductor,
    vehiculo_id: v.vehiculo_id,
    movil: v.movil,
    pasajeros: v.pasajeros,
    desde: v.desde,
    hasta: v.hasta,
    espera: v.espera,
    notas: v.notas,
    estado: v.conductor || v.movil ? "asignado" : "pendiente",
    creado_por: yo?.id ?? null,
  }));
  const { error: e2 } = await supabase.from("agenda_viajes").insert(nuevos);
  if (e2) return { error: errorDb(e2) };
  revalidar();
  redirect(`/agenda/viajes?fecha=${hasta}`);
}

/* ------------------------------ Importación ------------------------------ */

export type FilaImportarViaje = FilaPlanilla & { clave: string };
export type ResultadoImportar = { error?: string; nuevos?: number; repetidos?: number };

/**
 * Importa un lote de filas de la planilla. Las que ya estaban (misma clave)
 * no se duplican. Reconoce chofer, móvil y cliente cuando puede.
 */
export async function importarViajes(filas: FilaImportarViaje[]): Promise<ResultadoImportar> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede importar viajes." };
  if (!Array.isArray(filas) || filas.length === 0) return { nuevos: 0, repetidos: 0 };
  if (filas.length > 1000) return { error: "Lote demasiado grande." };

  const [{ data: ps, error: e1 }, { data: vs }, { data: cs }, { data: al }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre_completo").eq("activo", true),
    supabase.from("vehiculos").select("id, nombre, patente, modelo"),
    supabase.from("agenda_clientes").select("id, nombre"),
    supabase.from("agenda_empresa_alias").select("texto, cliente_id"),
  ]);
  if (e1) return { error: errorDb(e1) };
  const choferes: ChoferRef[] = (ps || []).map((p) => ({ id: p.id, nombre: p.nombre_completo || "" }));
  const vehiculos = (vs || []) as VehiculoRef[];
  const clientes = new Map<string, string>();
  for (const c of cs || []) clientes.set(normalizar(c.nombre), c.id);
  for (const a of al || []) clientes.set(normalizar(a.texto), a.cliente_id);

  // Claves ya importadas en las fechas del lote (por rango de fechas, de a 1000)
  const fechas = filas.map((r) => r.fecha).sort();
  const existentes = new Set<string>();
  for (let desde = 0; ; desde += 1000) {
    const { data: ya, error: e2 } = await supabase
      .from("agenda_viajes")
      .select("import_clave")
      .gte("fecha", fechas[0])
      .lte("fecha", fechas[fechas.length - 1])
      .not("import_clave", "is", null)
      .order("id")
      .range(desde, desde + 999);
    if (e2) return { error: errorDb(e2) };
    for (const r of ya || []) existentes.add(r.import_clave);
    if (!ya || ya.length < 1000) break;
  }

  const hoy = hoyPy();
  const nuevos = filas
    .filter((r) => !existentes.has(r.clave))
    .map((r) => {
      const chofer_id = buscarChofer(r.conductor, choferes);
      const vehiculo_id = buscarVehiculo(r.movil, vehiculos);
      const cancelado = /CANCELAD/.test(normalizar(`${r.pasajeros} ${r.notas} ${r.conductor}`));
      const asignado = Boolean(r.conductor || r.movil);
      const estado: EstadoViaje = cancelado
        ? "cancelado"
        : r.fecha < hoy
          ? asignado
            ? "finalizado"
            : "pendiente"
          : asignado
            ? "asignado"
            : "pendiente";
      const notas = [r.horaTexto ? `Hora: ${r.horaTexto}` : null, r.notas].filter(Boolean).join(" · ") || null;
      return {
        fecha: r.fecha,
        hora: r.hora,
        cliente_id: r.empresa ? clientes.get(normalizar(r.empresa)) ?? null : null,
        empresa: r.empresa,
        chofer_id,
        conductor: r.conductor,
        vehiculo_id,
        movil: r.movil,
        pasajeros: r.pasajeros,
        desde: r.desde,
        hasta: r.hasta,
        espera: r.espera,
        notas,
        estado,
        import_clave: r.clave,
        creado_por: yo?.id ?? null,
      };
    });
  if (nuevos.length) {
    const { error } = await supabase.from("agenda_viajes").insert(nuevos);
    if (error) return { error: errorDb(error) };
  }
  return { nuevos: nuevos.length, repetidos: filas.length - nuevos.length };
}

export async function terminarImportacion() {
  revalidar();
}

/** Guarda a qué cliente corresponde cada forma de escribir la empresa y vincula los viajes ya cargados. */
export async function vincularEmpresas(pares: { texto: string; cliente_id: string }[]): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede hacer esto." };
  const validos = pares.filter((p) => p.texto && p.cliente_id);
  if (!validos.length) return { success: "Nada para vincular." };
  const filas = validos.map((p) => ({ texto: normalizar(p.texto), cliente_id: p.cliente_id }));
  const { error } = await supabase.from("agenda_empresa_alias").upsert(filas, { onConflict: "texto" });
  if (error) return { error: errorDb(error) };
  for (const p of validos) {
    await supabase.from("agenda_viajes").update({ cliente_id: p.cliente_id }).eq("empresa", p.texto).is("cliente_id", null);
  }
  revalidar();
  return { success: `${validos.length} vinculadas.` };
}

export type PlanCliente = {
  accion: "crear" | "vincular" | "nada";
  cliente_id?: string;
  nombre: string;
  tipo: string;
  variantes: string[];
};

/**
 * Antes de importar: crea los clientes que faltan y recuerda cómo se escribió
 * cada empresa en la planilla, para que los viajes queden vinculados.
 */
export async function prepararClientes(plan: PlanCliente[]): Promise<Estado & { creados?: number }> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede hacer esto." };
  const { data: cs, error } = await supabase.from("agenda_clientes").select("id, nombre");
  if (error) return { error: errorDb(error) };
  const existentes = new Map((cs || []).map((c) => [normalizar(c.nombre), c.id as string]));
  let creados = 0;
  const alias: { texto: string; cliente_id: string }[] = [];
  for (const p of plan) {
    if (p.accion === "nada" || !p.variantes.length) continue;
    let id = p.accion === "vincular" ? p.cliente_id ?? null : null;
    if (p.accion === "crear") {
      const nombre = (p.nombre || "").trim();
      if (!nombre) continue;
      id = existentes.get(normalizar(nombre)) ?? null;
      if (!id) {
        const { data, error: e } = await supabase
          .from("agenda_clientes")
          .insert({ nombre, tipo: esTipoCliente(p.tipo) ? p.tipo : "industrial" })
          .select("id")
          .single();
        if (e) return { error: errorDb(e) };
        id = data.id as string;
        existentes.set(normalizar(nombre), id);
        creados++;
      }
    }
    if (!id) continue;
    for (const v of p.variantes) alias.push({ texto: normalizar(v), cliente_id: id });
  }
  const unicos = Array.from(new Map(alias.map((a) => [a.texto, a])).values());
  for (let i = 0; i < unicos.length; i += 500) {
    const { error: e } = await supabase.from("agenda_empresa_alias").upsert(unicos.slice(i, i + 500), { onConflict: "texto" });
    if (e) return { error: errorDb(e) };
  }
  // Viajes ya cargados con esas empresas, sin cliente: se vinculan
  for (const p of plan) {
    const id = unicos.find((a) => p.variantes.some((v) => normalizar(v) === a.texto))?.cliente_id;
    if (!id || p.accion === "nada") continue;
    await supabase.from("agenda_viajes").update({ cliente_id: id }).in("empresa", p.variantes).is("cliente_id", null);
  }
  return { creados };
}
