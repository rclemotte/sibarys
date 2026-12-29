"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, esSuperadmin, perfilActual, tienePermiso } from "@/lib/permisos";
import { esTipoCliente, leerTipo, normalizarCedula, texto } from "@/lib/agenda";
import { cargarTiposExtra } from "@/lib/tiposCliente";
import { normalizar } from "@/lib/viajes";
import { datosDelCliente } from "@/lib/clienteDatos";

export type Estado = { error?: string; success?: string };

async function requireAdmin() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  return { supabase, ok: esAdminRol(yo?.rol), clientes: tienePermiso(yo, "puede_gestionar_clientes") };
}

const SIN_PERMISO_CLIENTES = "Solo el súper admin (o quien él habilite) puede crear o cambiar clientes.";

function errorDb(e: { code?: string; message: string }, repetido: string): string {
  if (e.code === "23505") return repetido;
  if (e.code === "42P01" || /does not exist|schema cache/i.test(e.message))
    return "Falta correr la migración de Agenda en Supabase (migracion_agenda_01_clientes.sql).";
  return "No se pudo guardar: " + e.message;
}

function revalidar() {
  revalidatePath("/agenda", "layout");
}

/* ------------------------------ Clientes ------------------------------ */

function datosCliente(f: FormData) {
  return {
    nombre: texto(f.get("nombre")),
    tipo: String(f.get("tipo") || ""),
    razon_social: texto(f.get("razon_social")),
    ruc: texto(f.get("ruc")),
    contacto: texto(f.get("contacto")),
    telefono: texto(f.get("telefono")),
    email: texto(f.get("email")),
    notas: texto(f.get("notas")),
  };
}

export async function guardarCliente(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok, clientes } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar clientes." };
  if (!clientes) return { error: SIN_PERMISO_CLIENTES };
  const id = texto(f.get("id"));
  const d: ReturnType<typeof datosCliente> & { categoria_id?: string | null } = datosCliente(f);
  if (!d.nombre) return { error: "Ingresá el nombre del cliente." };
  const elegido = leerTipo(d.tipo, await cargarTiposExtra(supabase));
  if (!elegido) return { error: "Elegí el tipo de cliente." };
  d.tipo = elegido.tipo;
  // categoria_id solo si hay tipo creado (o si había uno y se cambió a un base)
  if (elegido.categoria_id || f.get("tenia_categoria") === "1") d.categoria_id = elegido.categoria_id;

  if (id) {
    const { data: antes } = await supabase.from("agenda_clientes").select("nombre").eq("id", id).maybeSingle();
    const { error } = await supabase.from("agenda_clientes").update(d).eq("id", id);
    if (error) return { error: errorDb(error, "Ya hay otro cliente con ese nombre.") };
    // Si cambió el nombre, sus traslados también lo muestran corregido
    if (antes && antes.nombre !== d.nombre) {
      await supabase.from("agenda_viajes").update({ empresa: d.nombre }).eq("cliente_id", id);
      await supabase.from("agenda_empresa_alias").upsert({ texto: normalizar(antes.nombre), cliente_id: id }, { onConflict: "texto" });
    }
    revalidar();
    return { success: "Cliente actualizado." };
  }
  const { data, error } = await supabase.from("agenda_clientes").insert(d).select("id").single();
  if (error) {
    const { data: ya } = await supabase.from("agenda_clientes").select("id, activo").ilike("nombre", d.nombre).maybeSingle();
    if (ya && !ya.activo)
      return { error: "Ese cliente ya existe pero está desactivado. Buscalo en la lista (aparece como Inactivo) y reactivalo desde su ficha." };
    return { error: errorDb(error, "Ya existe un cliente con ese nombre.") };
  }
  revalidar();
  redirect(`/agenda/clientes/${data.id}`);
}

export async function alternarCliente(f: FormData) {
  const { supabase, ok, clientes } = await requireAdmin();
  if (!ok || !clientes) return;
  const id = String(f.get("id"));
  const activo = f.get("activo") === "true";
  await supabase.from("agenda_clientes").update({ activo: !activo }).eq("id", id);
  revalidar();
}

/* -------------------------------- Sedes ------------------------------- */

export async function guardarSede(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar sedes." };
  const id = texto(f.get("id"));
  const cliente_id = texto(f.get("cliente_id"));
  const d = {
    nombre: texto(f.get("nombre")),
    direccion: texto(f.get("direccion")),
    ciudad: texto(f.get("ciudad")),
    ubicacion: texto(f.get("ubicacion")),
  };
  if (!cliente_id) return { error: "Falta el cliente." };
  if (!d.nombre) return { error: "Ingresá el nombre." };

  const { error } = id
    ? await supabase.from("agenda_sedes").update(d).eq("id", id)
    : await supabase.from("agenda_sedes").insert({ ...d, cliente_id });
  if (error) return { error: errorDb(error, "Ese cliente ya tiene una con ese nombre.") };
  // La planta también queda como Lugar, para elegirla en Desde/Hasta sin cargarla dos veces.
  if (!id) {
    const nombreLugar = d.nombre!.trim().replace(/\s+/g, " ").toUpperCase();
    const { data: ya } = await supabase.from("agenda_lugares").select("id").ilike("nombre", nombreLugar).maybeSingle();
    if (!ya)
      await supabase
        .from("agenda_lugares")
        .insert({ nombre: nombreLugar, direccion: d.direccion, ubicacion: d.ubicacion });
  }
  revalidar();
  return { success: id ? "Guardado." : "Agregada. También quedó en Lugares." };
}

export async function alternarSede(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const activo = f.get("activo") === "true";
  await supabase.from("agenda_sedes").update({ activo: !activo }).eq("id", id);
  revalidar();
}

/* ------------------------------ Pasajeros ----------------------------- */

/** Solo los campos que vienen en el formulario (los que no pide el tipo de cliente no se tocan). */
function datosPasajero(f: FormData) {
  const d: Record<string, string | null> = {
    nombre: texto(f.get("nombre")),
    cedula: normalizarCedula(f.get("cedula")),
  };
  for (const k of ["telefono", "sede_id", "turno", "direccion", "ubicacion", "notas", "parada_id"])
    if (f.has(k)) d[k] = texto(f.get(k));
  return d as { nombre: string | null; cedula: string | null } & Record<string, string | null>;
}

export async function guardarPasajero(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede cargar pasajeros." };
  const id = texto(f.get("id"));
  const cliente_id = texto(f.get("cliente_id"));
  const d = datosPasajero(f);
  if (!cliente_id) return { error: "Elegí el cliente." };
  if (!d.nombre) return { error: "Ingresá el nombre del pasajero." };

  if (id) {
    const { error } = await supabase.from("agenda_pasajeros").update(d).eq("id", id);
    if (error) return { error: errorDb(error, "Ya hay otro pasajero de este cliente con esa cédula.") };
    revalidar();
    redirect(`/agenda/pasajeros?cliente=${cliente_id}`);
  }
  const { error } = await supabase.from("agenda_pasajeros").insert({ ...d, cliente_id });
  if (error) return { error: errorDb(error, "Ya hay un pasajero de este cliente con esa cédula.") };
  revalidar();
  return { success: `${d.nombre} agregado.` };
}

export async function alternarPasajero(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  const id = String(f.get("id"));
  const activo = f.get("activo") === "true";
  await supabase.from("agenda_pasajeros").update({ activo: !activo }).eq("id", id);
  revalidar();
}

export type FilaImportar = {
  nombre: string;
  cedula: string | null;
  telefono: string | null;
  sede: string | null;
  turno: string | null;
  direccion: string | null;
  ubicacion: string | null;
};

export type ResultadoImportar = { error?: string; nuevos?: number; actualizados?: number; sedesNuevas?: number };

/**
 * Carga masiva desde Excel. Si la cédula ya existe en el cliente, actualiza
 * los datos que vengan completos; si no, crea el pasajero. Las plantas/hoteles que no existan se crean.
 */
export async function importarPasajeros(clienteId: string, filas: FilaImportar[]): Promise<ResultadoImportar> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede importar pasajeros." };
  if (!clienteId) return { error: "Elegí el cliente." };
  const vistas = new Set<string>();
  const validas = filas
    .map((r) => ({ ...r, nombre: (r.nombre || "").trim(), cedula: normalizarCedula(r.cedula) }))
    .filter((r) => r.nombre)
    // Una misma cédula repetida en el archivo: queda la primera
    .filter((r) => {
      if (!r.cedula) return true;
      if (vistas.has(r.cedula)) return false;
      vistas.add(r.cedula);
      return true;
    });
  if (validas.length === 0) return { error: "No hay filas con nombre para importar." };
  if (validas.length > 2000) return { error: "Son demasiadas filas de una vez (máximo 2.000)." };

  // Sedes: crear las que falten
  const { data: sedesData, error: eSedes } = await supabase
    .from("agenda_sedes")
    .select("id, nombre")
    .eq("cliente_id", clienteId);
  if (eSedes) return { error: errorDb(eSedes, "") };
  const sedes = new Map((sedesData || []).map((s) => [s.nombre.trim().toLowerCase(), s.id as string]));
  const faltan = Array.from(
    new Set(validas.map((r) => (r.sede || "").trim()).filter((s) => s && !sedes.has(s.toLowerCase())))
  );
  let sedesNuevas = 0;
  if (faltan.length) {
    const { data: creadas, error } = await supabase
      .from("agenda_sedes")
      .insert(faltan.map((nombre) => ({ cliente_id: clienteId, nombre })))
      .select("id, nombre");
    if (error) return { error: errorDb(error, "Hubo un problema creando las plantas.") };
    for (const s of creadas || []) sedes.set(s.nombre.trim().toLowerCase(), s.id);
    sedesNuevas = creadas?.length ?? 0;
  }

  // Pasajeros existentes por cédula
  const { data: existentes, error: eP } = await supabase
    .from("agenda_pasajeros")
    .select("id, cedula")
    .eq("cliente_id", clienteId)
    .not("cedula", "is", null);
  if (eP) return { error: errorDb(eP, "") };
  const porCedula = new Map((existentes || []).map((p) => [p.cedula as string, p.id as string]));

  const nuevos: Record<string, unknown>[] = [];
  let actualizados = 0;
  for (const r of validas) {
    const fila = {
      cliente_id: clienteId,
      nombre: r.nombre,
      cedula: r.cedula,
      telefono: texto(r.telefono),
      sede_id: r.sede ? sedes.get(r.sede.trim().toLowerCase()) ?? null : null,
      turno: texto(r.turno),
      direccion: texto(r.direccion),
      ubicacion: texto(r.ubicacion),
      activo: true,
    };
    const existe = r.cedula ? porCedula.get(r.cedula) : undefined;
    if (existe) {
      // Lo que viene vacío en el Excel no borra lo que ya estaba cargado
      const cambios = Object.fromEntries(Object.entries(fila).filter(([, v]) => v !== null && v !== ""));
      const { error } = await supabase.from("agenda_pasajeros").update(cambios).eq("id", existe);
      if (error) return { error: errorDb(error, "Cédula repetida.") };
      actualizados++;
    } else {
      nuevos.push(fila);
    }
  }
  if (nuevos.length) {
    const { error } = await supabase.from("agenda_pasajeros").insert(nuevos);
    if (error) return { error: errorDb(error, "Hay cédulas repetidas en el archivo.") };
  }
  revalidar();
  return { nuevos: nuevos.length, actualizados, sedesNuevas };
}

/* ------------------------ Unir y eliminar clientes ------------------------ */

/**
 * Une un cliente con otro (por ejemplo "AE ARG" y "AER ARG"): pasa sus viajes,
 * plantas, pasajeros, tarifas y formas de escribirlo al cliente elegido y lo borra.
 */
export async function unirClientes(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok, clientes } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede unir clientes." };
  if (!clientes) return { error: SIN_PERMISO_CLIENTES };
  // Se queda ESTE cliente (destino); los elegidos (origenes) se suman a él y se borran.
  const destino = texto(f.get("id"));
  const origenes = Array.from(new Set(f.getAll("origen").map(String))).filter((x) => x && x !== destino);
  const sueltos = Array.from(new Set(f.getAll("suelto").map(String))).filter(Boolean);
  if (!destino || (!origenes.length && !sueltos.length)) return { error: "Elegí al menos un cliente para sumar." };
  const { data: dest } = await supabase.from("agenda_clientes").select("nombre").eq("id", destino).maybeSingle();
  if (!dest) return { error: "No encontré el cliente." };

  for (const origen of origenes) {
    const { data: o } = await supabase.from("agenda_clientes").select("nombre").eq("id", origen).maybeSingle();
    if (!o) continue;
    // Los traslados pasan al cliente que queda, también con su nombre (así no siguen saliendo aparte)
    await supabase.from("agenda_viajes").update({ cliente_id: destino, empresa: dest.nombre }).eq("cliente_id", origen);
    await supabase.from("agenda_empresa_alias").update({ cliente_id: destino }).eq("cliente_id", origen);
    await supabase.from("agenda_empresa_alias").upsert({ texto: normalizar(o.nombre), cliente_id: destino }, { onConflict: "texto" });
    for (const tabla of ["agenda_sedes", "agenda_pasajeros", "agenda_tarifas", "agenda_tramos"]) {
      const { error } = await supabase.from(tabla).update({ cliente_id: destino }).eq("cliente_id", origen);
      if (error) {
        const { data: filas } = await supabase.from(tabla).select("id").eq("cliente_id", origen);
        for (const r of filas || []) await supabase.from(tabla).update({ cliente_id: destino }).eq("id", r.id);
      }
    }
    const { error } = await supabase.from("agenda_clientes").delete().eq("id", origen);
    if (error) return { error: errorDb(error, "") };
  }
  // Traslados "sin vincular" (empresa escrita a mano, sin cliente): pasan a este cliente
  let nSueltos = 0;
  for (const texto of sueltos) {
    const { count } = await supabase
      .from("agenda_viajes")
      .update({ cliente_id: destino, empresa: dest.nombre }, { count: "exact" })
      .is("cliente_id", null)
      .eq("empresa", texto);
    nSueltos += count ?? 0;
    await supabase.from("agenda_empresa_alias").upsert({ texto: normalizar(texto), cliente_id: destino }, { onConflict: "texto" });
  }
  revalidar();
  const partes = [
    origenes.length ? (origenes.length === 1 ? "1 cliente" : `${origenes.length} clientes`) : "",
    sueltos.length ? `${nSueltos} traslados sin vincular` : "",
  ].filter(Boolean);
  return { success: `Listo: se sumaron ${partes.join(" y ")} a ${dest.nombre}.` };
}

/** Elimina un cliente. Sus viajes quedan (con la empresa escrita), sin vincular. */
export async function eliminarCliente(f: FormData) {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  // Eliminar: solo el súper admin, y solo si el cliente no tiene nada cargado.
  if (!esSuperadmin(yo?.rol)) return;
  const id = String(f.get("id"));
  if ((await datosDelCliente(supabase, id)).total > 0) return;
  await supabase.from("agenda_clientes").delete().eq("id", id);
  revalidar();
  redirect("/agenda/clientes");
}

/* ------------------------------ Tipos de cliente ------------------------------ */

const BASES = ["industrial", "tripulacion", "diplomacia", "hotel", "variable"];

/** Crea o edita un tipo de cliente (nombre + "funciona como"). */
export async function guardarTipoCliente(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok, clientes } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede crear tipos de cliente." };
  if (!clientes) return { error: SIN_PERMISO_CLIENTES };
  const id = texto(f.get("id"));
  const nombre = texto(f.get("nombre"))?.replace(/\s+/g, " ") ?? null;
  const base = String(f.get("base") || "");
  if (!nombre) return { error: "Poné el nombre del tipo." };
  if (!BASES.includes(base)) return { error: "Elegí cómo funciona este tipo." };
  const d = { nombre, base, descripcion: texto(f.get("descripcion")) };
  const { error } = id
    ? await supabase.from("agenda_tipos_cliente").update(d).eq("id", id)
    : await supabase.from("agenda_tipos_cliente").insert(d);
  if (error) {
    if (/agenda_tipos_cliente/.test(error.message) && /exist|relation|schema cache/i.test(error.message))
      return { error: "Falta correr el SQL migracion_agenda_09_tipos_cliente." };
    return { error: errorDb(error, "Ya hay un tipo con ese nombre.") };
  }
  // Si cambió cómo funciona, sus clientes pasan a funcionar igual
  if (id) await supabase.from("agenda_clientes").update({ tipo: base }).eq("categoria_id", id);
  revalidatePath("/agenda", "layout");
  return { success: id ? "Tipo actualizado." : "Tipo creado. Ya se puede elegir al cargar un cliente." };
}

export async function alternarTipoCliente(f: FormData) {
  const { supabase, ok, clientes } = await requireAdmin();
  if (!ok || !clientes) return;
  const id = String(f.get("id"));
  const activo = f.get("activo") === "1";
  await supabase.from("agenda_tipos_cliente").update({ activo: !activo }).eq("id", id);
  revalidatePath("/agenda", "layout");
}

/**
 * Busca nombres de empresa escritos en traslados que no están vinculados a ningún
 * cliente (los "sin vincular" del reporte), para sumarlos a un cliente.
 */
export async function buscarSueltos(q: string): Promise<{ texto: string; n: number }[]> {
  const { supabase, ok } = await requireAdmin();
  const t = q.trim();
  if (!ok || t.length < 2) return [];
  const { data } = await supabase
    .from("agenda_viajes")
    .select("empresa")
    .is("cliente_id", null)
    .ilike("empresa", `%${t.replace(/[%_]/g, "")}%`)
    .limit(5000);
  const cuenta = new Map<string, number>();
  for (const r of data || []) if (r.empresa) cuenta.set(r.empresa, (cuenta.get(r.empresa) ?? 0) + 1);
  return Array.from(cuenta, ([texto, n]) => ({ texto, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 20);
}
