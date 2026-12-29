"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual, tienePermiso } from "@/lib/permisos";
import { esTipoCliente, leerTipo, texto } from "@/lib/agenda";
import { cargarTiposExtra } from "@/lib/tiposCliente";
import {
  DOMICILIO,
  ESTADOS,
  errorNombrePasajero,
  nombrePropio,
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
  NOMBRE_SERVICIO,
  servicioDe,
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
  if (!ok) return { error: "Solo la administración puede cargar traslados." };

  const id = texto(f.get("id"));
  const fecha = String(f.get("fecha") || "");
  if (!esFecha(fecha)) return { error: "Elegí la fecha del traslado." };
  const anio = +fecha.slice(0, 4);
  if (anio < 2020 || anio > 2035) return { error: "Revisá el año de la fecha." };
  const hora = leerHora(f.get("hora"));
  if (!hora) return { error: "Poné la hora del traslado." };

  const cliente_id = texto(f.get("cliente_id"));
  if (!cliente_id) return { error: "Elegí el cliente. Si no existe, primero hay que darlo de alta." };
  const paxIds = f.getAll("pasajero_id").map(String).filter(Boolean);
  if (!paxIds.length) return { error: "Agregá al menos un pasajero de la lista del cliente." };
  const desdeV = String(f.get("desde") || "");
  const hastaV = String(f.get("hasta") || "");
  if (!desdeV || !hastaV) return { error: "Elegí desde dónde y hasta dónde." };
  if (desdeV === hastaV) return { error: "Desde y hasta no pueden ser el mismo lugar." };
  const chofer_id = texto(f.get("chofer_id"));
  const vehiculo_id = texto(f.get("vehiculo_id"));

  const lugarId = (v: string) => (v.startsWith("lugar:") ? v.slice(6) : null);
  const idsLugar = [lugarId(desdeV), lugarId(hastaV)].filter(Boolean) as string[];
  const [{ data: cli }, { data: paxs }, { data: lugs }, { data: cho }, { data: veh }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre").eq("id", cliente_id).maybeSingle(),
    supabase.from("agenda_pasajeros").select("id, nombre, cliente_id").in("id", paxIds),
    idsLugar.length ? supabase.from("agenda_lugares").select("id, nombre").in("id", idsLugar) : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
    chofer_id ? supabase.from("perfiles").select("nombre_completo").eq("id", chofer_id).maybeSingle() : Promise.resolve({ data: null }),
    vehiculo_id ? supabase.from("vehiculos").select("nombre").eq("id", vehiculo_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!cli) return { error: "No encontré el cliente." };
  const pasajeros = paxIds.map((pid) => (paxs || []).find((p) => p.id === pid)).filter(Boolean) as { id: string; nombre: string; cliente_id: string }[];
  if (pasajeros.length !== paxIds.length || pasajeros.some((p) => p.cliente_id !== cliente_id))
    return { error: "Los pasajeros tienen que ser del cliente elegido." };
  const nombreLugar = (v: string) => (v === DOMICILIO ? DOMICILIO : (lugs || []).find((l) => l.id === lugarId(v))?.nombre ?? null);
  const desde = nombreLugar(desdeV);
  const hasta = nombreLugar(hastaV);
  if (!desde || !hasta) return { error: "Elegí los lugares de la lista." };

  const conductor = (cho as { nombre_completo?: string } | null)?.nombre_completo ?? null;
  const movil = (veh as { nombre?: string } | null)?.nombre ?? null;
  const d = {
    fecha,
    hora,
    cliente_id,
    empresa: cli.nombre as string,
    chofer_id,
    conductor,
    vehiculo_id,
    movil,
    pasajeros: pasajeros.map((p) => p.nombre).join(" / "),
    desde,
    hasta,
    desde_lugar_id: lugarId(desdeV),
    hasta_lugar_id: lugarId(hastaV),
    espera: texto(f.get("espera")),
    notas: texto(f.get("notas")),
    vuelo: texto(f.get("vuelo"))?.toUpperCase().replace(/\s+/g, "") ?? null,
    servicio: f.get("servicio") === "fijo" ? "fijo" : f.get("servicio") === "variable" ? "variable" : null,
    actualizado_por: yo?.id ?? null,
    actualizado_en: new Date().toISOString(),
  };

  async function guardarPax(viajeId: string) {
    await supabase.from("agenda_viaje_pasajeros").delete().eq("viaje_id", viajeId);
    await supabase.from("agenda_viaje_pasajeros").insert(pasajeros.map((p, i) => ({ viaje_id: viajeId, pasajero_id: p.id, orden: i })));
  }

  // Sin vuelo no se manda la columna (así guardar anda aunque falte el SQL 08).
  if (!d.vuelo) delete (d as { vuelo?: string | null }).vuelo;
  // El servicio se guarda solo si no es el de siempre (fijo si salió de un tramo, si no variable):
  // así guardar anda aunque falte el SQL 11.
  if (d.servicio) {
    const { data: previo } = id
      ? await supabase.from("agenda_viajes").select("tramo_id, servicio").eq("id", id).maybeSingle()
      : { data: null };
    const porDefecto = previo?.tramo_id ? "fijo" : "variable";
    if (d.servicio === porDefecto && !previo?.servicio) delete (d as { servicio?: string | null }).servicio;
  } else delete (d as { servicio?: string | null }).servicio;
  const errorVuelo = (e: { message: string }) =>
    /vuelo/i.test(e.message)
      ? "Falta correr el SQL migracion_agenda_08_vuelo para guardar el número de vuelo."
      : /servicio/i.test(e.message)
        ? "Falta correr el SQL migracion_agenda_11_servicio para guardar si es tramo fijo o variable."
        : null;

  if (id) {
    const { data: antes } = await supabase.from("agenda_viajes").select("*").eq("id", id).maybeSingle();
    if (!antes) return { error: "No encontré el traslado." };
    const estado = estadoSegunAsignacion(antes.estado as EstadoViaje, Boolean(conductor || movil));
    const { error } = await supabase.from("agenda_viajes").update({ ...d, estado }).eq("id", id);
    if (error) return { error: errorVuelo(error) ?? errorDb(error) };
    await guardarPax(id);
    const campos: [string, string | null, string | null][] = [
      ["Fecha", antes.fecha, d.fecha],
      ["Hora", (antes.hora ?? "").slice(0, 5) || null, d.hora],
      ["Cliente", antes.empresa, d.empresa],
      ["Pasajeros", antes.pasajeros, d.pasajeros],
      ["Desde", antes.desde, d.desde],
      ["Hasta", antes.hasta, d.hasta],
      ["Conductor", antes.conductor, d.conductor],
      ["Móvil", antes.movil, d.movil],
      ["Espera", antes.espera, d.espera],
      ["Vuelo", antes.vuelo ?? null, d.vuelo ?? null],
      ["Servicio", NOMBRE_SERVICIO[servicioDe(antes)], d.servicio ? NOMBRE_SERVICIO[d.servicio as "fijo" | "variable"] : NOMBRE_SERVICIO[servicioDe(antes)]],
      ["Otros datos", antes.notas, d.notas],
    ];
    const cambios = campos
      .filter(([, a, b]) => (a ?? "") !== (b ?? ""))
      .map(([c, a, b]) => `${c}: ${a ?? "—"} → ${b ?? "—"}`);
    if (antes.estado !== estado) cambios.push(`Estado: ${ESTADOS[antes.estado as EstadoViaje].nombre} → ${ESTADOS[estado].nombre}`);
    await registrar(supabase, id, cambios, yo?.id);
    revalidar();
    redirect(`/agenda/viajes?fecha=${fecha}`);
  }

  const estado: EstadoViaje = conductor || movil ? "asignado" : "pendiente";
  const { data, error } = await supabase
    .from("agenda_viajes")
    .insert({ ...d, estado, creado_por: yo?.id ?? null })
    .select("id")
    .single();
  if (error) return { error: errorVuelo(error) ?? errorDb(error) };
  await guardarPax(data.id);
  await registrar(supabase, data.id, ["Traslado cargado"], yo?.id);
  revalidar();
  if (f.get("seguir") === "1")
    redirect(`/agenda/viajes/nuevo?${new URLSearchParams({ fecha, ok: String(Date.now()), cliente: cliente_id, v: data.id })}`);
  // Al agendar se genera el voucher del traslado.
  redirect(`/imprimir/voucher/${data.id}?nuevo=1`);
}

/* ------------------------- Altas rápidas desde el traslado ------------------------- */

export type Alta = { error?: string; id?: string; nombre?: string; detalle?: string | null };

/** Da de alta un lugar fijo (nombre único) con su ubicación. */
export async function crearLugar(nombre: string, direccion: string, ubicacion: string): Promise<Alta> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede agregar lugares." };
  const n = nombre.trim().replace(/\s+/g, " ").toUpperCase();
  if (n.length < 3) return { error: "Poné el nombre del lugar." };
  const { data: ya } = await supabase.from("agenda_lugares").select("id, nombre").ilike("nombre", n).maybeSingle();
  if (ya) return { id: ya.id, nombre: ya.nombre };
  const { data, error } = await supabase
    .from("agenda_lugares")
    .insert({ nombre: n, direccion: direccion.trim() || null, ubicacion: ubicacion.trim() || null, creado_por: yo?.id ?? null })
    .select("id, nombre, direccion")
    .single();
  if (error) return { error: errorDb(error) };
  // Sin revalidatePath: refrescaría el formulario del traslado que se está cargando.
  return { id: data.id, nombre: data.nombre, detalle: data.direccion };
}

/** Da de alta un pasajero del cliente, con nombre y apellido obligatorios. */
export async function crearPasajeroRapido(
  clienteId: string,
  nombre: string,
  apellido: string,
  telefono: string,
  direccion: string,
  ubicacion: string
): Promise<Alta> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede agregar pasajeros." };
  if (!clienteId) return { error: "Primero elegí el cliente." };
  const err = errorNombrePasajero(nombre, apellido);
  if (err) return { error: err };
  const completo = nombrePropio(`${nombre} ${apellido}`);
  const { data: ya } = await supabase
    .from("agenda_pasajeros")
    .select("id, nombre, direccion")
    .eq("cliente_id", clienteId)
    .ilike("nombre", completo)
    .maybeSingle();
  if (ya) return { id: ya.id, nombre: ya.nombre, detalle: ya.direccion };
  const { data, error } = await supabase
    .from("agenda_pasajeros")
    .insert({
      cliente_id: clienteId,
      nombre: completo,
      telefono: telefono.trim() || null,
      direccion: direccion.trim() || null,
      ubicacion: ubicacion.trim() || null,
    })
    .select("id, nombre, direccion")
    .single();
  if (error) return { error: errorDb(error) };
  return { id: data.id, nombre: data.nombre, detalle: data.direccion };
}


export async function cambiarEstado(f: FormData) {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const estado = String(f.get("estado"));
  if (!esEstado(estado)) return;
  // Cancelar (o reactivar un cancelado) solo con permiso del súper admin.
  const { data: antes } = await supabase.from("agenda_viajes").select("estado").eq("id", id).maybeSingle();
  if ((estado === "cancelado" || antes?.estado === "cancelado") && !tienePermiso(yo, "puede_anular_traslados")) {
    revalidar();
    return;
  }
  const { error } = await supabase
    .from("agenda_viajes")
    .update({ estado, actualizado_en: new Date().toISOString(), actualizado_por: yo?.id ?? null })
    .eq("id", id);
  if (!error && antes && antes.estado !== estado)
    await registrar(supabase, id, [`Estado: ${ESTADOS[antes.estado as EstadoViaje].nombre} → ${ESTADOS[estado].nombre}`], yo?.id);
  revalidar();
}

export async function eliminarViaje(f: FormData) {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok || !tienePermiso(yo, "puede_anular_traslados")) return;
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
  if (!data?.length) return { error: "Ese día no tiene traslados para copiar." };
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
    ...(v.vuelo ? { vuelo: v.vuelo } : {}),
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
 * no se duplican. Reconoce conductor, móvil y cliente cuando puede.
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
  const { supabase, yo, ok: esAdmin } = await requireAdmin();
  const ok = esAdmin && tienePermiso(yo, "puede_gestionar_clientes");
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

/** Da de alta un cliente desde el traslado (nombre y tipo; el resto después en su ficha). */
export async function crearClienteRapido(nombre: string, tipo: string): Promise<Alta & { tipo?: string }> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede agregar clientes." };
  if (!tienePermiso(yo, "puede_gestionar_clientes"))
    return { error: "Solo el súper admin (o quien él habilite) puede crear clientes." };
  const n = nombre.trim().replace(/\s+/g, " ").toUpperCase();
  if (n.length < 2) return { error: "Poné el nombre del cliente." };
  const elegido = leerTipo(tipo, await cargarTiposExtra(supabase));
  if (!elegido) return { error: "Elegí el tipo de cliente." };
  const { data: ya } = await supabase.from("agenda_clientes").select("id, nombre, tipo, activo").ilike("nombre", n).maybeSingle();
  if (ya) {
    if (!ya.activo) await supabase.from("agenda_clientes").update({ activo: true }).eq("id", ya.id);
    return { id: ya.id, nombre: ya.nombre, tipo: ya.tipo };
  }
  const { data, error } = await supabase.from("agenda_clientes").insert({ nombre: n, tipo: elegido.tipo, ...(elegido.categoria_id ? { categoria_id: elegido.categoria_id } : {}) }).select("id, nombre, tipo").single();
  if (error) {
    if (/tipo_check|violates check/i.test(error.message)) return { error: "Falta correr el SQL migracion_agenda_07 (tipo Variable)." };
    return { error: errorDb(error) };
  }
  return { id: data.id, nombre: data.nombre, tipo: data.tipo };
}
