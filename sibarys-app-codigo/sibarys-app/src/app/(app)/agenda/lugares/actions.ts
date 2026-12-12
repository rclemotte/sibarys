"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual } from "@/lib/permisos";
import { texto } from "@/lib/agenda";

export type Estado = { error?: string; success?: string };

async function requireAdmin() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  return { supabase, yo, ok: esAdminRol(yo?.rol) };
}

function errorDb(e: { code?: string; message: string }): string {
  if (e.code === "23505") return "Ya existe un lugar con ese nombre.";
  if (e.code === "42P01" || /does not exist|schema cache/i.test(e.message))
    return "Falta correr la migración de lugares en Supabase (migracion_agenda_04_lugares.sql).";
  return "No se pudo guardar: " + e.message;
}

export async function guardarLugar(_prev: Estado, f: FormData): Promise<Estado> {
  const { supabase, yo, ok } = await requireAdmin();
  if (!ok) return { error: "Solo la administración puede editar lugares." };
  const id = texto(f.get("id"));
  const nombre = (texto(f.get("nombre")) ?? "").replace(/\s+/g, " ").toUpperCase();
  if (nombre.length < 3) return { error: "Poné el nombre del lugar." };
  const d = { nombre, direccion: texto(f.get("direccion")), ubicacion: texto(f.get("ubicacion")) };
  const { error } = id
    ? await supabase.from("agenda_lugares").update(d).eq("id", id)
    : await supabase.from("agenda_lugares").insert({ ...d, creado_por: yo?.id ?? null });
  if (error) return { error: errorDb(error) };
  if (id) {
    // El nombre nuevo también en los traslados que ya lo usan
    await supabase.from("agenda_viajes").update({ desde: nombre }).eq("desde_lugar_id", id);
    await supabase.from("agenda_viajes").update({ hasta: nombre }).eq("hasta_lugar_id", id);
  }
  revalidatePath("/agenda/lugares");
  return { success: id ? "Guardado." : `${nombre} agregado.` };
}

export async function alternarLugar(f: FormData) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return;
  await supabase.from("agenda_lugares").update({ activo: f.get("activo") !== "true" }).eq("id", String(f.get("id")));
  revalidatePath("/agenda/lugares");
}
