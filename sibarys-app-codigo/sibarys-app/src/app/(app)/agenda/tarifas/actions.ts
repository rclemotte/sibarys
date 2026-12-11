"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual } from "@/lib/permisos";
import { texto } from "@/lib/agenda";
import { CATEGORIAS, leerPrecio, type FilaTarifa, type Moneda } from "@/lib/tarifas";
import { adivinarTipo, normalizar } from "@/lib/viajes";

export type Estado = { error?: string; success?: string };

async function requireAdmin() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  return { supabase, ok: esAdminRol(yo?.rol) };
}

function errorDb(e: { code?: string; message: string }): string {
  if (e.code === "42P01" || /does not exist|schema cache/i.test(e.message))
    return "Falta correr la migración de viajes en Supabase (migracion_agenda_02_viajes.sql).";
  return "No se pudo guardar: " + e.message;
}

type Supa = ReturnType<typeof createClient>;

/** Borra las tarifas de un recorrido (todas las categorías). */
async function borrarRuta(supabase: Supa, cliente: string | null, origen: string | null, destino: string, moneda: string) {
  let q = supabase.from("agenda_tarifas").delete().eq("destino", destino).eq("moneda", moneda);
  q = cliente ? q.eq("cliente_id", cliente) : q.is("cliente_id", null);
  q = origen ? q.eq("origen", origen) : q.is("origen", null);
  return q;
}

export async function guardarRuta(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede editar el tarifario." };
  const cliente_id = texto(f.get("cliente_id"));
  const moneda = (f.get("moneda") === "PYG" ? "PYG" : "USD") as Moneda;
  const origen = texto(f.get("origen"));
  const destino = texto(f.get("destino"));
  const notas = texto(f.get("notas"));
  if (!destino) return { error: "Ingresá el destino o servicio." };
  const filas = CATEGORIAS.map((c) => ({ c: c.valor, p: leerPrecio(f.get(`precio_${c.valor}`), moneda) }))
    .filter((x) => x.p !== null)
    .map((x) => ({ cliente_id, origen, destino, categoria: x.c, precio: x.p!, moneda, notas }));
  if (!filas.length) return { error: "Cargá al menos un precio." };

  // Si se editó un recorrido existente, se reemplaza
  const antes = texto(f.get("antes_destino"));
  if (antes) {
    const { error } = await borrarRuta(supabase, cliente_id, texto(f.get("antes_origen")), antes, String(f.get("antes_moneda") || moneda));
    if (error) return { error: errorDb(error) };
  }
  await borrarRuta(supabase, cliente_id, origen, destino, moneda);
  const { error } = await supabase.from("agenda_tarifas").insert(filas);
  if (error) return { error: errorDb(error) };
  revalidatePath("/agenda/tarifas");
  return { success: "Guardado." };
}

export async function eliminarRuta(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await borrarRuta(
    supabase,
    texto(f.get("cliente_id")),
    texto(f.get("origen")),
    String(f.get("destino") || ""),
    String(f.get("moneda") || "USD")
  );
  revalidatePath("/agenda/tarifas");
}

/** Importa un tarifario completo para un cliente (reemplaza los recorridos con el mismo nombre). */
export async function importarTarifas(clienteId: string | null, moneda: Moneda, filas: FilaTarifa[]): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede importar tarifas." };
  if (!filas.length) return { error: "No hay tarifas para importar." };
  const nuevas: Record<string, unknown>[] = [];
  const vistos = new Set<string>();
  for (const r of filas) {
    for (const [cat, precio] of Object.entries(r.precios)) {
      const k = `${(r.origen ?? "").toLowerCase()}|${r.destino.toLowerCase()}|${cat}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      nuevas.push({ cliente_id: clienteId, origen: r.origen, destino: r.destino, categoria: cat, precio, moneda });
    }
  }
  for (const r of filas) {
    const { error } = await borrarRuta(supabase, clienteId, r.origen, r.destino, moneda);
    if (error) return { error: errorDb(error) };
  }
  const { error } = await supabase.from("agenda_tarifas").insert(nuevas);
  if (error) return { error: errorDb(error) };
  revalidatePath("/agenda/tarifas");
  return { success: `${filas.length} recorridos importados.` };
}

/** Importa una hoja "TARIFARIO <cliente>" de la planilla: busca el cliente por nombre (o lo crea). */
export async function importarTarifarioDe(nombreCliente: string, moneda: Moneda, filas: FilaTarifa[]): Promise<Estado> {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede importar tarifas." };
  const nombre = nombreCliente.trim();
  if (!nombre) return importarTarifas(null, moneda, filas);
  const [{ data: cs, error }, { data: al }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre"),
    supabase.from("agenda_empresa_alias").select("texto, cliente_id"),
  ]);
  if (error) return { error: errorDb(error) };
  const k = normalizar(nombre);
  let id =
    (cs || []).find((c) => normalizar(c.nombre) === k)?.id ?? (al || []).find((a) => a.texto === k)?.cliente_id ?? null;
  if (!id) {
    const { data, error: e } = await supabase
      .from("agenda_clientes")
      .insert({ nombre, tipo: adivinarTipo(nombre) })
      .select("id")
      .single();
    if (e) return { error: errorDb(e) };
    id = data.id;
  }
  return importarTarifas(id, moneda, filas);
}
